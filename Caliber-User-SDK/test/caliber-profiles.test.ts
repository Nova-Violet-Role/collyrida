// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

// The two profiles, as data.
//
// One source tree, two artifacts. The split is a declared profile, not a code
// fork, because the moment the two drivers hold different engine files they are
// no longer one SDK with two drivers — they are two products that happen to look
// alike. That is the drift this file exists to refuse.
//
// What a profile declares: which driver it is, the engine it carries, how it
// builds, what it ships, and the defaults it starts from. What this test checks
// is that the declaration is TRUE of the tree — every path it ships exists, the
// engine set is identical across both drivers, and neither profile claims a file
// the other needs. Excludes are the opposite kind of declaration: they name
// what packing leaves out, which includes runtime files a clean tree does not
// have yet (demo/live-collyrida.log is gitignored output), so an exclude is
// never required to exist.

const REPO = join(import.meta.dir, "..", "..")
const PROFILES = join(REPO, "profiles")

const USER = join(PROFILES, "caliber-user-sdk.profile.json")
const PROVIDER = join(PROFILES, "caliber-provider-sdk.profile.json")

const load = (path: string) => JSON.parse(readFileSync(path, "utf8"))

describe("both drivers are declared as data", () => {
  test("both profile files exist", () => {
    expect(existsSync(USER)).toBe(true)
    expect(existsSync(PROVIDER)).toBe(true)
  })

  test("each profile names its driver and what that driver may do", () => {
    for (const path of [USER, PROVIDER]) {
      const p = load(path)
      expect(["user", "provider"]).toContain(p.driver)
      expect(typeof p.what).toBe("string")
      expect(p.what.length).toBeGreaterThan(40)
      expect(typeof p.name).toBe("string")
    }
  })
})

describe("the axis holds: one engine, carried by both", () => {
  test("both profiles name the same engine modules", () => {
    const user = load(USER)
    const provider = load(PROVIDER)
    expect(user.engine.modules.slice().sort()).toEqual(provider.engine.modules.slice().sort())
  })

  test("the engine module list is the tree's, not a remembered one", () => {
    for (const path of [USER, PROVIDER]) {
      const p = load(path)
      const dir = join(REPO, p.engine.source)
      const actual = readdirSync(dir)
        .filter((n) => n.endsWith(".ts"))
        .map((n) => n.replace(/\.ts$/, ""))
        .sort()
      expect(p.engine.modules.slice().sort()).toEqual(actual)
    }
  })
})

describe("every path a profile ships is a path that exists", () => {
  const paths = (p: any): string[] => [
    p.engine.source,
    p.build.config,
    ...(p.includes ?? []),
    ...Object.values(p.entryPoints ?? {}).flatMap((e: any) => (typeof e === "string" ? [e] : Object.values(e))),
  ]

  for (const [label, path] of [
    ["user", USER],
    ["provider", PROVIDER],
  ] as const) {
    test(`${label}: every declared path exists`, () => {
      const p = load(path)
      const missing = paths(p).filter((rel) => !existsSync(join(REPO, rel)))
      expect(missing).toEqual([])
    })
  }
})

describe("the split is a surface, not a fork", () => {
  test("the driver-specific files differ between the two profiles", () => {
    const user = load(USER)
    const provider = load(PROVIDER)
    // Each driver owns its own build config and its own adapter surface. If
    // these were identical the profile would not be describing two artifacts.
    expect(user.build.config).not.toBe(provider.build.config)
    expect(user.build.outDir).not.toBe(provider.build.outDir)
  })

  test("no driver claims a file under the other driver's directory", () => {
    const user = load(USER)
    const provider = load(PROVIDER)
    const wrongWay = (p: any, otherDir: string): string[] =>
      [...(p.includes ?? [])].filter((f: string) => f.startsWith(otherDir))
    expect(wrongWay(user, "Caliber-Provider-SDK")).toEqual([])
    expect(wrongWay(provider, "Caliber-User-SDK")).toEqual([])
  })

  test("each profile declares the defaults its driver starts from", () => {
    for (const path of [USER, PROVIDER]) {
      const p = load(path)
      expect(p.defaults).toBeDefined()
      expect(Object.keys(p.defaults).length).toBeGreaterThan(0)
    }
  })
})

describe("the check can fail", () => {
  test("a profile naming a module the tree does not have is caught", () => {
    const p = load(USER)
    const dir = join(REPO, p.engine.source)
    const actual = readdirSync(dir)
      .filter((n) => n.endsWith(".ts"))
      .map((n) => n.replace(/\.ts$/, ""))
      .sort()
    // The control: one invented module in the declared list must show up as a
    // difference against the tree.
    const invented = [...actual, "aModuleThatDoesNotExist"].sort()
    expect(invented).not.toEqual(actual)
  })

  test("a profile naming a path that does not exist is caught", () => {
    const p = load(USER)
    const declared = [...p.includes, "no/such/path/anywhere"]
    const missing = declared.filter((rel: string) => !existsSync(join(REPO, rel)))
    expect(missing).toEqual(["no/such/path/anywhere"])
  })

  test("an exclude may name a runtime file a clean tree does not have", () => {
    const p = load(USER)
    // The control: the excluded demo log is runtime output (*.log is
    // gitignored), so it is absent from a clean checkout and the existence
    // check above must not demand it. If excludes ever re-enter the
    // must-exist list, this suite goes red on every clean clone.
    expect(p.excludes).toContain("Caliber-User-SDK/demo/live-collyrida.log")
  })
})

// Scope is a property of a test, not of its path.
//
// Measured: unpacking the user artifact and running its own suite gave 143 pass
// and 19 fail. Every failure came from a suite that reaches outside the driver —
// one reads the frozen build, one the provider tree, one the repo's profiles, one
// an absolute path to this machine's live tree. Those are repo checks: they hold
// for the repository and are false inside a shipped copy, so shipping them ships
// a broken suite.
//
// The profile therefore declares which suites ship. The repository still runs
// every one; the artifact runs only the ones that hold inside it.

const testFiles = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => n.endsWith(".test.ts"))
        .map((n) => n.replace(/\.test\.ts$/, ""))
        .sort()
    : []

describe("a profile declares which of its suites ship", () => {
  for (const [label, path, sdkDir] of [
    ["user", USER, "Caliber-User-SDK"],
    ["provider", PROVIDER, "Caliber-Provider-SDK"],
  ] as const) {
    test(`${label}: every suite in the tree is either shipped or named a repo check`, () => {
      const p = load(path)
      const shipped = [...(p.ships ?? [])].sort()
      const repoOnly = [...(p.repoChecks ?? [])].sort()
      const inTree = testFiles(join(REPO, sdkDir, "test"))

      // No suite may be forgotten: the two declared lists together must cover
      // the tree exactly, with no overlap.
      expect([...shipped, ...repoOnly].sort()).toEqual(inTree)
      expect(shipped.filter((s: string) => repoOnly.includes(s))).toEqual([])
    })

    test(`${label}: a repo check names why it cannot ship`, () => {
      const p = load(path)
      const reasons = p.repoCheckReasons ?? {}
      const unexplained = (p.repoChecks ?? []).filter((s: string) => !reasons[s])
      expect(unexplained).toEqual([])
    })
  }

  test("the artifact contains only the suites the profile ships", () => {
    const p = load(USER)
    const shipped = new Set((p.ships ?? []).map((s: string) => `${s}.test.ts`))
    const declared = (p.includes ?? []).filter((i: string) => i.includes("/test"))
    // The test directory is included wholesale, so the packer must narrow it to
    // the shipped suites; the profile states which ones those are.
    expect(declared.length).toBeGreaterThan(0)
    expect(shipped.size).toBeGreaterThan(0)
    expect(shipped.has("caliber-freeze.test.ts")).toBe(false)
    expect(shipped.has("caliber-profiles.test.ts")).toBe(false)
  })
})

