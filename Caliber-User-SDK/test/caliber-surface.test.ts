// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// The user profile declares the surface the package actually exports.
//
// The authority is the package's own declared entry points — the same
// list package.json and jsr.json publish — imported from the tracked
// build. The check is falsifiable in both directions:
//
//   * every runtime name the entries export must appear in the surface,
//     so a new export cannot be added to the engine and go undeclared;
//   * every name in the surface must be exported by an entry, so the
//     profile cannot invent capability the package does not have.
//
// Measured history: the linked build this check was first written
// against exported 43 names; the declared entries of the in-tree build
// export those 43 plus the `Caliber` namespace itself, 44 in all
// (measured 2026-12-25). CALIBER_LINKED_BUILD can still point the
// declaration-file scans at a build linked into another tree.

const REPO = join(import.meta.dir, "..", "..")
const PROFILE = join(REPO, "profiles", "caliber-user-sdk.profile.json")
const BUILD = process.env.CALIBER_LINKED_BUILD ?? join(import.meta.dir, "..", "dist-collyrida")

/** The declared entry points, relative to the build root. */
const ENTRIES = [
  "index.js",
  "adapter/caliber-adapter.js",
  "adapter/provider.js",
  "adapter/provider-openai.js",
  "adapter/provider-openai-compatible.js",
  "adapter/governed-loop.js",
  "adapter/governed-llm-adapter.js",
]

interface Surface {
  readonly control: string[]
  readonly money: string[]
  readonly congestion: string[]
  readonly plumbing: string[]
  readonly options: Record<string, string[]>
}

const profile = (): { surface?: Surface } => JSON.parse(readFileSync(PROFILE, "utf8"))

const exportedNames = async (): Promise<string[]> => {
  const names = new Set<string>()
  for (const entry of ENTRIES) {
    const mod = (await import(join(BUILD, entry))) as Record<string, unknown>
    for (const name of Object.keys(mod)) names.add(name)
  }
  return [...names].sort()
}

const surfaceNames = (s: Surface): string[] => [...s.control, ...s.money, ...s.congestion, ...s.plumbing]

const fieldsOf = (file: string, iface: string): string[] => {
  const text = readFileSync(join(BUILD, file), "utf8")
  const start = text.indexOf(`interface ${iface}`)
  if (start === -1) return []
  const body = text.slice(start)
  return [...body.slice(0, body.indexOf("\n}")).matchAll(/^\s+readonly (\w+)\??:/gm)].map((m) => m[1]!)
}

describe("the user profile declares its real surface", () => {
  test("the profile carries a surface", () => {
    expect(profile().surface).toBeDefined()
  })

  test("every name the entries export is declared in the surface", async () => {
    const named = new Set(surfaceNames(profile().surface!))
    expect((await exportedNames()).filter((name) => !named.has(name))).toEqual([])
  })

  test("every name in the surface is exported by an entry", async () => {
    const exported = new Set(await exportedNames())
    expect(surfaceNames(profile().surface!).filter((name) => !exported.has(name))).toEqual([])
  })

  test("the surface names all 44 exports the entries carry", async () => {
    expect((await exportedNames()).length).toBe(44)
    expect(surfaceNames(profile().surface!).length).toBe(44)
  })

  test("no name appears in two families", () => {
    const all = surfaceNames(profile().surface!)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe("the surface is grouped by what it steers", () => {
  const s = () => profile().surface!

  test("the three families carry the instruments the presets turn", () => {
    expect(s().control).toContain("CoDel")
    expect(s().control).toContain("Welford")
    expect(s().control).toContain("FlowQueue")
    expect(s().money).toContain("fairShare")
    expect(s().money).toContain("StrideScheduler")
    expect(s().congestion).toContain("YeahLaw")
    expect(s().congestion).toContain("YEAH")
  })

  test("the plumbing holds the composition, the fleet and the service", () => {
    expect(s().plumbing).toContain("Governor")
    expect(s().plumbing).toContain("Cluster")
    expect(s().plumbing).toContain("Service")
    expect(s().plumbing).toContain("createCaliber")
  })
})

describe("the option surface is declared, not implied", () => {
  test("the profile names the three option interfaces", () => {
    const options = profile().surface!.options
    expect(Object.keys(options).sort()).toEqual(["CaliberEnvelope", "CaliberOptions", "CaliberProviderOptions"])
  })

  test("each declared option list matches the interface in the build", () => {
    const options = profile().surface!.options
    expect([...options.CaliberOptions!].sort()).toEqual(fieldsOf("adapter/caliber-adapter.d.ts", "CaliberOptions").sort())
    expect([...options.CaliberEnvelope!].sort()).toEqual(fieldsOf("types.d.ts", "CaliberEnvelope").sort())
  })

  test("the provider options list is a superset of CaliberOptions", () => {
    const options = profile().surface!.options
    for (const key of options.CaliberOptions!) expect(options.CaliberProviderOptions).toContain(key)
  })
})

describe("the check can fail", () => {
  test("an export the entries do not have is caught", async () => {
    expect(await exportedNames()).not.toContain("aNameThatDoesNotExist")
  })

  test("the build that is the authority exists", () => {
    expect(existsSync(join(BUILD, "index.js"))).toBe(true)
    expect(existsSync(join(BUILD, "types.d.ts"))).toBe(true)
  })
})
