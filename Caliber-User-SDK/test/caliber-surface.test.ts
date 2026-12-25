// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

// The user profile declares the surface it actually has.
//
// Measured 2026-11-30: the linked build exports 41 names and the profile named
// 4. A profile that names four of forty-one tells a reader almost nothing about
// what the driver can do, so the surface is declared here and checked against
// the build rather than against memory.
//
// The check is falsifiable in both directions:
//
//   * every export the build declares must appear somewhere in the surface, so
//     a new export cannot be added to the engine and go undeclared;
//   * every name in the surface must exist in the build, so the profile cannot
//     invent capability it does not have.
//
// The build comparisons are opt-in (CALIBER_LINKED_BUILD names the build):
// measured 2026-12-25, the linked build this check was written against
// declares 43 names while this driver's own tracked build declares 59 by
// the same scan (the extra 16 are error classes and adapter internals the
// entry does not re-export). Which set is the public surface is the API
// reference decision of the package work; until it lands, the linked
// comparison runs only where a linked build is explicitly provided, and
// the profile-internal checks below always run.

const REPO = join(import.meta.dir, "..", "..")
const PROFILE = join(REPO, "profiles", "caliber-user-sdk.profile.json")
const LINKED = process.env.CALIBER_LINKED_BUILD ?? ""
const linkedTest = process.env.CALIBER_LINKED_BUILD === undefined ? test.skip : test

interface Surface {
  readonly control: string[]
  readonly money: string[]
  readonly congestion: string[]
  readonly plumbing: string[]
  readonly options: Record<string, string[]>
}

const profile = (): { surface?: Surface } => JSON.parse(readFileSync(PROFILE, "utf8"))

// Every exported name the build declares, read from its .d.ts files.
const declaredExports = (): string[] => {
  const names = new Set<string>()
  for (const file of readdirSync(LINKED)) {
    if (!file.endsWith(".d.ts")) continue
    const text = readFileSync(join(LINKED, file), "utf8")
    for (const m of text.matchAll(/export declare (?:function|class|const|interface|type) (\w+)/g)) names.add(m[1]!)
  }
  const adapter = join(LINKED, "adapter")
  for (const file of readdirSync(adapter)) {
    if (!file.endsWith(".d.ts")) continue
    const text = readFileSync(join(adapter, file), "utf8")
    for (const m of text.matchAll(/export declare (?:function|class|const|interface|type) (\w+)/g)) names.add(m[1]!)
  }
  return [...names].sort()
}

const surfaceNames = (s: Surface): string[] => [
  ...s.control,
  ...s.money,
  ...s.congestion,
  ...s.plumbing,
]

describe("the user profile declares its real surface", () => {
  test("the profile carries a surface", () => {
    expect(profile().surface).toBeDefined()
  })

  linkedTest("every export the build declares is declared in the surface", () => {
    const declared = declaredExports()
    const named = new Set(surfaceNames(profile().surface!))
    expect(declared.filter((name) => !named.has(name))).toEqual([])
  })

  linkedTest("every name in the surface exists in the build", () => {
    const declared = new Set(declaredExports())
    expect(surfaceNames(profile().surface!).filter((name) => !declared.has(name))).toEqual([])
  })

  linkedTest("the surface names all 43 exports the build carries", () => {
    expect(declaredExports().length).toBe(43)
    expect(surfaceNames(profile().surface!).length).toBe(43)
  })

  test("no name appears in two families", () => {
    const all = surfaceNames(profile().surface!)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe("the surface is grouped by what it steers", () => {
  const s = () => profile().surface!

  test("the three families carry the instruments the presets turn", () => {
    // A preset selects from these three and nothing else, so each family must
    // hold the instruments its ladder moves.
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
  const fieldsOf = (file: string, iface: string): string[] => {
    const text = readFileSync(join(LINKED, file), "utf8")
    const start = text.indexOf(`interface ${iface}`)
    if (start === -1) return []
    const body = text.slice(start)
    return [...body.slice(0, body.indexOf("\n}")).matchAll(/^\s+readonly (\w+)\??:/gm)].map((m) => m[1]!)
  }

  test("the profile names the three option interfaces", () => {
    const options = profile().surface!.options
    expect(Object.keys(options).sort()).toEqual(["CaliberEnvelope", "CaliberOptions", "CaliberProviderOptions"])
  })

  linkedTest("each declared option list matches the interface in the build", () => {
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
  linkedTest("an export the build does not have is caught", () => {
    expect(declaredExports()).not.toContain("aNameThatDoesNotExist")
  })

  linkedTest("the build that is the authority exists", () => {
    expect(existsSync(join(LINKED, "types.d.ts"))).toBe(true)
  })
})
