// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { Caliber } from "../src/caliber/service"
import { caliberFetch, governedModel, TIN_HEADER, FLOW_HEADER, withCaliber } from "../adapter/caliber-adapter"

// A service whose governor is on, with a tiny pool so pacing is observable.
const testService = (overrides: { enabled?: boolean; sustainable?: number } = {}) => {
  const layer = Caliber.layerWith({
    enabled: overrides.enabled ?? true,
    sustainableTokensPerMin: overrides.sustainable ?? 60_000,
    burstAllowanceTokens: 1_000,
  })
  return Effect.runSync(Effect.provide(Caliber.Service, layer)) as Caliber.Interface
}

const recorder = () => {
  const seen: { url: string; headers: Headers }[] = []
  const impl = (async (input: any, init: any) => {
    seen.push({ url: String(input), headers: new Headers(init?.headers) })
    return new Response("{}", { status: 200 })
  }) as typeof fetch
  return { impl, seen }
}

describe("adapter: caliberFetch", () => {
  test("strips the caliber headers before the request leaves", async () => {
    const { impl, seen } = recorder()
    const governed = caliberFetch(impl, testService())
    await governed("https://api.example.com/v1/chat", {
      method: "POST",
      headers: { [TIN_HEADER]: "interactive", [FLOW_HEADER]: "ses_1" },
      body: "{}",
    })
    expect(seen).toHaveLength(1)
    expect(seen[0].headers.get(TIN_HEADER)).toBeNull()
    expect(seen[0].headers.get(FLOW_HEADER)).toBeNull()
  })

  test("a 429 reaches the governor as a rate-limit loss", async () => {
    const service = testService()
    const impl = (async () => new Response("{}", { status: 429 })) as typeof fetch
    const governed = caliberFetch(impl, service)
    const response = await governed("https://api.example.com/v1/chat", { method: "POST", body: "{}" })
    expect(response.status).toBe(429)
    const stats = await Effect.runPromise(service.stats("https://api.example.com/v1/chat"))
    expect(stats?.lossCount).toBe(1)
  })

  test("a disabled governor passes the request straight through", async () => {
    const { impl, seen } = recorder()
    const governed = caliberFetch(impl, testService({ enabled: false }))
    await governed("https://api.example.com/v1/chat", { method: "POST", body: "{}" })
    expect(seen).toHaveLength(1)
  })
})

describe("adapter: withCaliber stamps tin and flow", () => {
  test("the factory receives a fetch, and the defaults reach the transport", async () => {
    const { impl, seen } = recorder()
    const service = testService()
    const captured: { fetch?: typeof fetch } = {}
    const provider = withCaliber(
      (settings: { fetch?: typeof fetch }) => {
        captured.fetch = settings.fetch
        return { made: true }
      },
      { fetch: impl },
      { tin: "bulk", flow: "tenant-7" },
      service,
    )
    expect(provider.made).toBe(true)
    expect(typeof captured.fetch).toBe("function")

    await captured.fetch!("https://api.example.com/v1/chat", { method: "POST", body: "{}" })
    expect(seen).toHaveLength(1)
    // The governor read them and deleted them; the transport must not see them.
    expect(seen[0].headers.get(TIN_HEADER)).toBeNull()
  })

  test("a caller's own fetch is composed, not replaced", async () => {
    let callerRan = 0
    const callerFetch = (async () => {
      callerRan++
      return new Response("{}", { status: 200 })
    }) as typeof fetch
    const captured: { fetch?: typeof fetch } = {}
    withCaliber(
      (settings: { fetch?: typeof fetch }) => {
        captured.fetch = settings.fetch
        return {}
      },
      { fetch: callerFetch },
      {},
      testService(),
    )
    await captured.fetch!("https://api.example.com/v1/chat", { method: "POST", body: "{}" })
    expect(callerRan).toBe(1)
  })

  test("a caller-supplied tin is not overwritten by the default", async () => {
    const { impl, seen } = recorder()
    const service = testService()
    const captured: { fetch?: typeof fetch } = {}
    withCaliber(
      (settings: { fetch?: typeof fetch }) => {
        captured.fetch = settings.fetch
        return {}
      },
      { fetch: impl },
      { tin: "bulk" },
      service,
    )
    // Pre-set the header the way a caller would for one interactive turn.
    await captured.fetch!("https://api.example.com/v1/chat", {
      method: "POST",
      headers: { [TIN_HEADER]: "interactive" },
      body: "{}",
    })
    expect(seen).toHaveLength(1)
  })
})

describe("adapter: governedModel", () => {
  test("paces and observes through doGenerate", async () => {
    const service = testService()
    const model = {
      doGenerate: async () => ({ ok: true }),
      doStream: async () => ({ ok: true }),
    }
    const governed = governedModel(model, service, { tin: "interactive" })
    const result = await governed.doGenerate({ prompt: [{ role: "user", content: "hi" }] })
    expect(result.ok).toBe(true)
    const stats = await Effect.runPromise(service.stats("caliber://model"))
    expect(stats).toBeDefined()
  })

  test("a loss status on the thrown error is reported", async () => {
    const service = testService()
    const model = {
      doGenerate: async () => {
        throw Object.assign(new Error("overloaded"), { statusCode: 503 })
      },
      doStream: async () => ({}),
    }
    const governed = governedModel(model, service, { tin: "bulk" })
    await expect(governed.doGenerate({ prompt: [] })).rejects.toThrow("overloaded")
    const stats = await Effect.runPromise(service.stats("caliber://model"))
    expect(stats?.lossCount).toBe(1)
  })
})
