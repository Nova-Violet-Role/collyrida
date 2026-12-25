// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { Caliber } from "../src/caliber/service"

// The switch, stated once and pinned once.
//
// Presence of the provider entry in the config IS the switch: an entry either
// names the Caliber adapter or it does not. The only other way to turn the
// governor off is a Layer override, which exists for tests and for an embedding
// host that wants a governor it never feeds. There is no environment variable
// that can enable it, because a stale value in a shell profile must not govern
// traffic against the operator's config.
//
// This file fails if a second rule appears anywhere in the sources.

const run = <A>(layer: Layer.Layer<Caliber.Service>, effect: Effect.Effect<A, never, Caliber.Service>) =>
  Effect.runSync(Effect.provide(effect, layer))

const zeroedStats = {
  cwnd: 0,
  mode: "disabled",
  lastRttMs: 0,
  pacedCount: 0,
  lossCount: 0,
  flowRatePerMin: 0,
  chargedTokens: 0,
}

describe("the caliber switch", () => {
  test("a service built with no override is on, because the entry is the switch", () => {
    const layer = Caliber.layerWith({})
    expect(run(layer, Effect.gen(function* () {
      const caliber = yield* Caliber.Service
      return yield* caliber.isEnabled()
    }))).toBe(true)
  })

  test("a layer override turns it off without touching any config", () => {
    const layer = Caliber.layerWith({ enabled: false })
    const observed = run(
      layer,
      Effect.gen(function* () {
        const caliber = yield* Caliber.Service
        return {
          enabled: yield* caliber.isEnabled(),
          stats: yield* caliber.stats("any"),
          scopes: yield* caliber.scopes(),
        }
      }),
    )
    expect(observed.enabled).toBe(false)
    expect(observed.stats).toEqual(zeroedStats)
    expect(observed.scopes).toEqual([])
  })

  test("an environment variable cannot turn it on or off", () => {
    const saved = process.env.OPENCODE_CALIBER
    try {
      process.env.OPENCODE_CALIBER = "false"
      expect(
        run(Caliber.layerWith({}), Effect.gen(function* () {
          const caliber = yield* Caliber.Service
          return yield* caliber.isEnabled()
        })),
      ).toBe(true)
    } finally {
      if (saved === undefined) delete process.env.OPENCODE_CALIBER
      else process.env.OPENCODE_CALIBER = saved
    }
  })

  test("no source file reads OPENCODE_CALIBER as a switch", async () => {
    const root = new URL("../", import.meta.url)
    const exact = /OPENCODE_CALIBER(?!_)/u
    const reads: string[] = []
    const skip = /(^|[\\/])(test|node_modules|dist|dist-caliber|\.pack[^\\/]*|\.pk\d)([\\/]|$)/u

    for await (const entry of new Bun.Glob("**/*.ts").scan({ cwd: Bun.fileURLToPath(root), onlyFiles: true })) {
      const normalized = entry.replaceAll("\\", "/")
      if (skip.test(normalized)) continue
      const text = await Bun.file(new URL(normalized, root)).text()
      for (const line of text.split("\n")) {
        const trimmed = line.trim()
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) continue
        if (exact.test(trimmed)) reads.push(`${normalized}: ${trimmed}`)
      }
    }

    expect(reads).toEqual([])
  })

  // The walk must be able to report. A tree it cannot read would pass the test
  // above while measuring nothing.
  test("the walk reaches the sources it claims to check", async () => {
    const root = new URL("../", import.meta.url)
    const seen: string[] = []
    for await (const entry of new Bun.Glob("**/*.ts").scan({ cwd: Bun.fileURLToPath(root), onlyFiles: true })) {
      seen.push(entry.replaceAll("\\", "/"))
    }
    expect(seen).toContain("src/caliber/service.ts")
  })
})
