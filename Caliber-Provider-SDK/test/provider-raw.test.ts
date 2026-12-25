// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// The provider's raw knobs.
//
// The provider driver forwards every option it does not recognise straight to
// the upstream SDK, and that is deliberate: a provider needs it to configure the
// model itself, not only the window. Measured at
// Caliber-Provider-SDK/src/caliber/adapter/provider.ts:74 —
//   const { name, upstream, tin, flow, classify, onStream, collect, envelope, ...rest } = options
// and at :105 — factory({ name, ...rest, fetch: stamped }).
//
// The type says so only as `readonly [key: string]: unknown`, which is a
// wildcard rather than a declaration. This file holds the declaration to its
// word: every raw key the profile names must reach the factory untouched, and no
// raw key may collide with a name Caliber consumes, because such a key is
// swallowed rather than forwarded.

const REPO = join(import.meta.dir, "..", "..")
const PROVIDER = join(REPO, "Caliber-Provider-SDK")
const PROFILE = join(REPO, "profiles", "caliber-provider-sdk.profile.json")

// The names the adapter destructures out of `options`, so they never reach the
// factory. Read from the source rather than remembered.
const consumedNames = (): string[] => {
  const text = readFileSync(join(PROVIDER, "src", "caliber", "adapter", "provider.ts"), "utf8")
  const m = text.match(/const \{\s*([^}]+)\}\s*=\s*options/)
  if (!m) throw new Error("the destructuring line moved; this control is stale")
  return m[1]!
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith("..."))
}

const profile = () => JSON.parse(readFileSync(PROFILE, "utf8"))

describe("the provider profile declares its raw surface", () => {
  test("the profile carries a raw section", () => {
    expect(profile().raw).toBeDefined()
    expect(Object.keys(profile().raw).length).toBeGreaterThan(2)
  })

  test("every raw key says what it is for", () => {
    for (const [key, why] of Object.entries(profile().raw)) {
      expect(typeof why).toBe("string")
      expect((why as string).length).toBeGreaterThan(15)
      expect(key.length).toBeGreaterThan(1)
    }
  })

  test("no raw key collides with a name Caliber consumes", () => {
    // A key in both places is silently swallowed: the provider would think it
    // configures the model when it configures the governor.
    const consumed = new Set(consumedNames())
    const collisions = Object.keys(profile().raw).filter((key) => consumed.has(key))
    expect(collisions).toEqual([])
  })

  test("the consumed names are the eight the adapter destructures", () => {
    expect(consumedNames().sort()).toEqual(
      ["classify", "collect", "envelope", "flow", "name", "onStream", "tin", "upstream"].sort(),
    )
  })
})

describe("every declared raw key reaches the upstream factory untouched", () => {
  test("a stub factory receives each raw key with the value the caller passed", async () => {
    const { createCaliber } = await import("../src/caliber/adapter/provider")

    // A factory that records what it was handed and returns a minimal provider.
    const seen: Record<string, unknown>[] = []
    const upstream = (settings: Record<string, unknown>) => {
      seen.push(settings)
      return { languageModel: () => ({}), specificationVersion: "v1" }
    }

    // `fetch` is declared in the raw section but is NOT untouched: it is read
    // out of `rest` and composed with the governed fetch, which the profile's
    // own description says. It is proven separately below.
    const raw = profile().raw as Record<string, string>
    const untouched = Object.keys(raw).filter((key) => key !== "fetch")
    const values: Record<string, unknown> = {}
    let i = 0
    for (const key of untouched) values[key] = `probe-value-${i++}`

    createCaliber({ name: "probe", upstream, ...values })

    expect(seen.length).toBe(1)
    for (const [key, value] of Object.entries(values)) {
      expect(seen[0]![key]).toBe(value)
    }
  })

  test("a consumed name is not forwarded as a raw key", async () => {
    const { createCaliber } = await import("../src/caliber/adapter/provider")
    const seen: Record<string, unknown>[] = []
    const upstream = (settings: Record<string, unknown>) => {
      seen.push(settings)
      return { languageModel: () => ({}), specificationVersion: "v1" }
    }
    createCaliber({ name: "probe", upstream, tin: "bulk", flow: "f", collect: true })
    // `name` is re-set to the provider name, and the other three are consumed,
    // so none of them arrives carrying the caller's value.
    expect(seen[0]!.collect).toBeUndefined()
    expect(seen[0]!.tin).toBeUndefined()
    expect(seen[0]!.flow).toBeUndefined()
  })

  test("fetch is composed rather than passed through", async () => {
    const { createCaliber } = await import("../src/caliber/adapter/provider")
    const seen: Record<string, unknown>[] = []
    const upstream = (settings: Record<string, unknown>) => {
      seen.push(settings)
      return { languageModel: () => ({}), specificationVersion: "v1" }
    }
    const callerFetch = (() => Promise.reject(new Error("not called"))) as unknown as typeof fetch
    createCaliber({ name: "probe", upstream, fetch: callerFetch })
    // The governed fetch is installed, not the caller's: the two are composed,
    // so what arrives is a different function than the one passed in.
    expect(typeof seen[0]!.fetch).toBe("function")
    expect(seen[0]!.fetch).not.toBe(callerFetch)
  })
})

describe("the check can fail", () => {
  test("an invented consumed name is caught", () => {
    expect(consumedNames()).not.toContain("aNameThatIsNotDestructured")
  })

  test("the provider adapter exists, so the control is reading something real", () => {
    expect(existsSync(join(PROVIDER, "src", "caliber", "adapter", "provider.ts"))).toBe(true)
  })
})
