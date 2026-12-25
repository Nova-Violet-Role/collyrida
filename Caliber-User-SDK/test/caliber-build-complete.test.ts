// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

// The build is real code, and real code can go stale.
//
// The engine source is `src/caliber/*.ts`; the build a consumer actually runs is
// `dist-collyrida/*.js`. When a module is added to the source and the build is
// not regenerated, the tests pass against the source while the shipped artifact
// is missing the feature entirely — measured: the user tree's build held 11
// modules where the source held 13, so `welford.js` and `envelope.js` were
// absent and every consumer of that build got an engine without them.
//
// The real plant is the live tree's `src/collyrida`; this repository mirrors it
// under `src/caliber`, and the build a consumer runs is `dist-collyrida`.
// `dist-caliber` is the old era — older code, not a second lane of the same
// work — so it is not compared here. Its only live rule is operational: it is
// never rebuilt, because a running session goes through it.
//
// This is the check that turns "the build exists" into "the build is the source".

const SDK = join(import.meta.dir, "..")
const REPO = join(SDK, "..")
const SRC = join(SDK, "src", "caliber")
const BUILD_UNDER_TEST = join(SDK, "dist-collyrida")

// The provider driver builds into `dist/src/caliber`, so it needs its own pair of
// paths. It is checked here rather than in its own suite because the defect is
// the same defect: measured 2026-11-29, its `dist` was stale too — the built
// `governor.js` still passed `codelIntervalSamples` while the source had moved
// to `codelSigmaMultiple`, so a consumer of that build got the 32-sigma engine.
const PROVIDER = join(REPO, "Caliber-Provider-SDK")
const PROVIDER_SRC = join(PROVIDER, "src", "caliber")
const PROVIDER_BUILD = join(PROVIDER, "dist", "src", "caliber")

const modules = (dir: string, ext: string): string[] =>
  existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith(ext)).sort() : []

const sourceModules = (): string[] => modules(SRC, ".ts").map((n) => n.replace(/\.ts$/, ""))

describe("the build under test carries the source it ships", () => {
  test("every engine module in the source has a built counterpart", () => {
    const built = new Set(modules(BUILD_UNDER_TEST, ".js").map((n) => n.replace(/\.js$/, "")))
    expect(sourceModules().filter((name) => !built.has(name))).toEqual([])
  })

  test("the provider driver's build carries its source too", () => {
    const built = new Set(modules(PROVIDER_BUILD, ".js").map((n) => n.replace(/\.js$/, "")))
    const source = modules(PROVIDER_SRC, ".ts").map((n) => n.replace(/\.ts$/, ""))
    expect(source.filter((name) => !built.has(name))).toEqual([])
  })

  test("every adapter in the source has a built counterpart", () => {
    const built = new Set(
      modules(join(BUILD_UNDER_TEST, "adapter"), ".js").map((n) => n.replace(/\.js$/, "")),
    )
    const source = modules(join(SRC, "adapter"), ".ts").map((n) => n.replace(/\.ts$/, ""))
    expect(source.filter((name) => !built.has(name))).toEqual([])
  })

  test("the build carries the engine's current fixes, not just the current file list", () => {
    // A file can exist and still be old. These are the capabilities the built
    // output must carry, read from the build rather than from the source.
    const read = (name: string): string => {
      const path = join(BUILD_UNDER_TEST, name)
      return existsSync(path) ? readFileSync(path, "utf8") : ""
    }
    expect(read("governor.js")).toContain("nestEnvelope")
    expect(read("governor.js")).toContain("codelSigmaMultiple")
    expect(read("types.js")).toContain("codelSigmaMultiple")
    expect(read("adapter/caliber-adapter.js")).toContain("chargeTokens")
  })

  test("the provider driver's build carries the same fixes", () => {
    const read = (name: string): string => {
      const path = join(PROVIDER_BUILD, name)
      return existsSync(path) ? readFileSync(path, "utf8") : ""
    }
    expect(read("governor.js")).toContain("codelSigmaMultiple")
    expect(read("types.js")).toContain("codelSigmaMultiple")
  })

  test("the check can fail", () => {
    // The control: the same comparison against a module list that omits welford
    // and envelope must report both, which is the exact state measured before
    // this file existed.
    const stale = new Set(
      modules(BUILD_UNDER_TEST, ".js")
        .map((n) => n.replace(/\.js$/, ""))
        .filter((n) => n !== "welford" && n !== "envelope"),
    )
    const missing = sourceModules().filter((name) => !stale.has(name))
    expect(missing).toContain("welford")
    expect(missing).toContain("envelope")
  })
})
