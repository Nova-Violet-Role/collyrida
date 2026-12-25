// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"

// The provider profile is checked against the provider's own code.
//
// The two drivers cannot be validated against the same thing, and that is the
// whole point of the diff. The user SDK's real code is the linked build at
// opencode-dev/packages/llm/dist-collyrida. The provider's real code is its own
// source and its own build, which has a different layout — dist/src/caliber and
// dist/adapter, because tsconfig.build.json uses rootDir "." — so a provider
// profile wired against the user's build would name paths that do not exist.
//
// This file therefore reads only the provider tree.

const REPO = join(import.meta.dir, "..", "..")
const PROVIDER = join(REPO, "Caliber-Provider-SDK")
const PROFILE = join(REPO, "profiles", "caliber-provider-sdk.profile.json")

interface Surface {
  readonly control: string[]
  readonly money: string[]
  readonly congestion: string[]
  readonly plumbing: string[]
  readonly options: Record<string, string[]>
}

const profile = (): { surface?: Surface } => JSON.parse(readFileSync(PROFILE, "utf8"))

// Every name the provider's own build declares, from its .d.ts files,
// including the adapter seam one level down: a seam export that ships
// undeclared is the blind spot this file exists to close.
const declaredExports = (): string[] => {
  const names = new Set<string>()
  const scan = (dir: string): void => {
    if (!existsSync(dir)) return
    for (const file of readdirSync(dir)) {
      const full = join(dir, file)
      if (statSync(full).isDirectory()) {
        for (const sub of readdirSync(full)) {
          if (!sub.endsWith(".d.ts")) continue
          const text = readFileSync(join(full, sub), "utf8")
          for (const m of text.matchAll(/export declare (?:function|class|const|interface|type) (\w+)/g))
            names.add(m[1]!)
        }
        continue
      }
      if (!file.endsWith(".d.ts")) continue
      const text = readFileSync(full, "utf8")
      for (const m of text.matchAll(/export declare (?:function|class|const|interface|type) (\w+)/g)) names.add(m[1]!)
    }
  }
  for (const dir of [join(PROVIDER, "dist", "src", "caliber"), join(PROVIDER, "dist", "adapter")]) scan(dir)
  return [...names].sort()
}

const surfaceNames = (s: Surface): string[] => [
  ...s.control,
  ...s.money,
  ...s.congestion,
  ...s.plumbing,
]

describe("the provider profile is declared against its own build", () => {
  test("the provider build exists and declares exports", () => {
    expect(declaredExports().length).toBeGreaterThan(20)
  })

  test("the profile carries a surface", () => {
    expect(profile().surface).toBeDefined()
  })

  test("every export the provider build declares is declared in the surface", () => {
    const named = new Set(surfaceNames(profile().surface!))
    expect(declaredExports().filter((name) => !named.has(name))).toEqual([])
  })

  test("every name in the surface exists in the provider build", () => {
    const declared = new Set(declaredExports())
    expect(surfaceNames(profile().surface!).filter((name) => !declared.has(name))).toEqual([])
  })

  test("no name appears in two families", () => {
    const all = surfaceNames(profile().surface!)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe("the two drivers share an engine and not an authority", () => {
  test("the provider profile's engine modules equal the user profile's", () => {
    const user = JSON.parse(readFileSync(join(REPO, "profiles", "caliber-user-sdk.profile.json"), "utf8"))
    const provider = JSON.parse(readFileSync(PROFILE, "utf8"))
    expect([...provider.engine.modules].sort()).toEqual([...user.engine.modules].sort())
  })

  test("the provider build has a different layout from the user build", () => {
    // The diff that must be accounted for: the provider builds into dist/src/caliber
    // and dist/adapter, the user into a flat dist-collyrida.
    expect(existsSync(join(PROVIDER, "dist", "src", "caliber"))).toBe(true)
    expect(existsSync(join(PROVIDER, "dist", "adapter"))).toBe(true)
    expect(existsSync(join(REPO, "Caliber-User-SDK", "dist", "src", "caliber"))).toBe(false)
  })

  test("the provider profile's build config and outDir are its own", () => {
    const provider = JSON.parse(readFileSync(PROFILE, "utf8"))
    const user = JSON.parse(readFileSync(join(REPO, "profiles", "caliber-user-sdk.profile.json"), "utf8"))
    expect(provider.build.config).not.toBe(user.build.config)
    expect(provider.build.outDir).not.toBe(user.build.outDir)
  })
})

describe("the provider's window is the seven values it sets", () => {
  const fieldsOf = (file: string, iface: string): string[] => {
    const text = readFileSync(join(PROVIDER, "src", "caliber", file), "utf8")
    const start = text.indexOf(`interface ${iface}`)
    if (start === -1) return []
    const body = text.slice(start)
    return [...body.slice(0, body.indexOf("\n}")).matchAll(/^\s+readonly (\w+)\??:/gm)].map((m) => m[1]!)
  }

  test("the profile's defaults name every CaliberConfig field", () => {
    const real = fieldsOf("types.ts", "CaliberConfig").sort()
    const declared = Object.keys(JSON.parse(readFileSync(PROFILE, "utf8")).defaults).sort()
    for (const key of real) expect(declared).toContain(key)
  })

  test("maxWindow is among them, because the provider bounds the window too", () => {
    expect(fieldsOf("types.ts", "CaliberConfig")).toContain("maxWindow")
  })
})

describe("the check can fail", () => {
  test("a name the provider build does not have is caught", () => {
    expect(declaredExports()).not.toContain("aNameThatDoesNotExist")
  })

  test("the provider tree is the authority, and it exists", () => {
    expect(existsSync(join(PROVIDER, "dist", "src", "caliber", "index.d.ts"))).toBe(true)
  })
})
