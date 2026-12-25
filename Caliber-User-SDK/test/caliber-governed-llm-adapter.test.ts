// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { GovernedLLMAdapter } from "../src/caliber/adapter/governed-llm-adapter"
import { Governor } from "../src/caliber/governor"
import { DEFAULT_CALIBER_CONFIG, type Tin } from "../src/caliber/types"

// RED: the governed LLM seam for the awesome-agent-sdk merge.
//
// Collyrida paces at the transport; the awesome loop thinks above an
// LLMAdapter. The seam is a decorator: pace before the send, observe the
// headers-time, report loss by status, settle with the provider bill —
// without rewriting a single content byte. Retry stays OUTSIDE (each
// attempt paces and reports); this unit never retries, it rethrows.
//
// Shape discipline: the stubs below follow the real LLMStream contract —
// an async-iterable of events plus usage/finishReason promises, single-use
// iteration, the finish event carrying the usage. The implementation takes
// only structural types and imports no @awesome-agent/* module, so the
// seam stays usable without the SDK (the caliber-adapter.ts precedent).

type StubUsage = { inputTokens: number; outputTokens: number }

type StubEvent =
  | { type: "text-delta"; text: string }
  | { type: "finish"; reason: "stop"; usage: StubUsage }

class StubRequestError extends Error {
  readonly status: number
  constructor(status: number, body: string) {
    super(`LLM request failed with status ${status}: ${body}`)
    this.name = "LLMRequestError"
    this.status = status
  }
}

const fakeCaliber = () => {
  const calls: Array<{ op: string; args: unknown[] }> = []
  return {
    calls,
    paceDelayMs: async (...args: unknown[]) => {
      calls.push({ op: "pace", args })
      return 0
    },
    observe: async (...args: unknown[]) => {
      calls.push({ op: "observe", args })
    },
    onLoss: async (...args: unknown[]) => {
      calls.push({ op: "loss", args })
    },
    settle: async (...args: unknown[]) => {
      calls.push({ op: "settle", args })
    },
    forgive: async (...args: unknown[]) => {
      calls.push({ op: "forgive", args })
    },
  }
}

const BILL = { inputTokens: 28, outputTokens: 576 }

const successInner = (text = "hello", usage: StubUsage = BILL) => ({
  stream: async (_request: unknown) => ({
    [Symbol.asyncIterator]: () =>
      (async function* (): AsyncGenerator<StubEvent> {
        yield { type: "text-delta", text }
        yield { type: "finish", reason: "stop", usage }
      })(),
    usage: Promise.resolve(usage),
    finishReason: Promise.resolve("stop" as const),
  }),
})

describe("GovernedLLMAdapter", () => {
  test("paces once, passes content through, settles exactly the bill", async () => {
    const cal = fakeCaliber()
    const governed = new GovernedLLMAdapter(successInner(), { caliber: cal, scope: "s", flow: "f" })
    const stream = await governed.stream({ model: "m", messages: [] })
    const texts: string[] = []
    for await (const event of stream) {
      if (event.type === "text-delta") texts.push(event.text)
    }
    expect(texts).toEqual(["hello"])
    expect(await stream.usage).toEqual(BILL)
    expect(await stream.finishReason).toBe("stop")
    expect(cal.calls.filter((call) => call.op === "pace")).toHaveLength(1)
    const settled = cal.calls.filter((call) => call.op === "settle")
    expect(settled).toHaveLength(1)
    expect(settled[0]?.args).toEqual(["s", "f", 604])
  })

  test("observes headers-time, not think-time", async () => {
    const order: string[] = []
    const cal = fakeCaliber()
    const observing = cal.observe
    cal.observe = async (...args: unknown[]) => {
      order.push("observed")
      return observing(...args)
    }
    // Deterministic: the first delta waits on a gate the test opens only
    // after stream() resolved, so any observe-after-first-event
    // implementation reports the inverted order instead of racing a clock.
    const { promise: gate, resolve: openGate } = Promise.withResolvers<void>()
    const thinkingInner = {
      stream: async (_request: unknown) => ({
        [Symbol.asyncIterator]: () =>
          (async function* (): AsyncGenerator<StubEvent> {
            await gate
            order.push("event")
            yield { type: "text-delta", text: "late" }
            yield { type: "finish", reason: "stop", usage: { inputTokens: 1, outputTokens: 1 } }
          })(),
        usage: Promise.resolve({ inputTokens: 1, outputTokens: 1 }),
        finishReason: Promise.resolve("stop" as const),
      }),
    }
    const governed = new GovernedLLMAdapter(thinkingInner, { caliber: cal, scope: "s", flow: "f" })
    const stream = await governed.stream({ model: "m", messages: [] })
    openGate()
    for await (const _event of stream) {
      // drain
    }
    expect(order).toEqual(["observed", "event"])
  })

  test("a 429 reports rate-limit and rethrows without settling", async () => {
    const cal = fakeCaliber()
    const failing = {
      stream: async (_request: unknown) => Promise.reject(new StubRequestError(429, "slow down")),
    }
    const governed = new GovernedLLMAdapter(failing, { caliber: cal, scope: "s", flow: "f" })
    await expect(governed.stream({ model: "m", messages: [] })).rejects.toThrow("status 429")
    expect(
      cal.calls.filter((call) => call.op === "forgive").map((call) => call.args),
    ).toEqual([["s", "f", 1]])
    expect(
      cal.calls.filter((call) => call.op === "loss").map((call) => call.args),
    ).toEqual([["s", "rate-limit"]])
    expect(cal.calls.filter((call) => call.op === "settle")).toHaveLength(0)
  })

  test("a 504 reports overload, a 500 reports nothing", async () => {
    for (const [status, expected] of [[504, [["s", "overload"]]], [500, []]] as const) {
      const cal = fakeCaliber()
      const failing = {
        stream: async (_request: unknown) => Promise.reject(new StubRequestError(status, "bad gateway")),
      }
      const governed = new GovernedLLMAdapter(failing, { caliber: cal, scope: "s", flow: "f" })
      await expect(governed.stream({ model: "m", messages: [] })).rejects.toThrow(`status ${status}`)
      expect(cal.calls.filter((call) => call.op === "loss").map((call) => call.args)).toEqual(expected)
    }
  })

  test("a mid-stream throw reports overload and settles nothing", async () => {
    const cal = fakeCaliber()
    const breakingInner = {
      stream: async (_request: unknown) => ({
        [Symbol.asyncIterator]: () =>
          (async function* (): AsyncGenerator<StubEvent> {
            yield { type: "text-delta", text: "partial" }
            throw new StubRequestError(529, "mid-stream cut")
          })(),
        usage: Promise.resolve({ inputTokens: 0, outputTokens: 0 }),
        finishReason: Promise.resolve("error" as const),
      }),
    }
    const governed = new GovernedLLMAdapter(breakingInner, { caliber: cal, scope: "s", flow: "f" })
    const stream = await governed.stream({ model: "m", messages: [] })
    await expect((async () => {
      for await (const _event of stream) {
        // drain until the cut
      }
    })()).rejects.toThrow("status 529")
    expect(
      cal.calls.filter((call) => call.op === "loss").map((call) => call.args),
    ).toEqual([["s", "overload"]])
    expect(cal.calls.filter((call) => call.op === "settle")).toHaveLength(0)
  })

  test("outer retry paces per attempt: one 504 then success paces twice, settles once", async () => {
    const cal = fakeCaliber()
    let attempts = 0
    const flaky = {
      stream: async (request: unknown) => {
        attempts += 1
        if (attempts === 1) throw new StubRequestError(504, "gateway timeout")
        return successInner().stream(request)
      },
    }
    // Stand-in for RetryLLMAdapter(governed, { isRetryable }) at merge time:
    // the retry lives OUTSIDE, so every attempt passes through the governor.
    const retryable = new Set([429, 500, 503, 504, 529])
    const isRetryable = (error: unknown) => error instanceof StubRequestError && retryable.has(error.status)
    const governed = new GovernedLLMAdapter(flaky, { caliber: cal, scope: "s", flow: "f" })
    let stream: AsyncIterable<StubEvent> | undefined
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        stream = await governed.stream({ model: "m", messages: [] })
        break
      } catch (error) {
        if (!isRetryable(error)) throw error
      }
    }
    if (!stream) throw new Error("the flaky stub never succeeded")
    for await (const _event of stream) {
      // drain
    }
    expect(attempts).toBe(2)
    expect(cal.calls.filter((call) => call.op === "pace")).toHaveLength(2)
    expect(cal.calls.filter((call) => call.op === "loss")).toHaveLength(1)
    expect(cal.calls.filter((call) => call.op === "settle")).toHaveLength(1)
  })

  test("retry excess forgiven against the real governor: two estimates, one bill, charged bill", async () => {
    // RRD-17: the failed attempt's estimate is forgiven, so a retried
    // turn ends exactly at the bill — 400 forgiven, 400 paced, 604
    // settled. Typical whenever prompt exceeds completion, not edge.
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    const tin: Tin = "bulk"
    const caliber = {
      paceDelayMs: (scope: string, _tin: Tin, cost?: number, flow?: string) =>
        Promise.resolve(gov.paceDelayMs(scope, _tin, cost, flow)),
      observe: (scope: string, rttMs: number) => Promise.resolve(gov.observe(scope, rttMs)),
      onLoss: (scope: string, kind: "rate-limit" | "overload" | "context-overflow") =>
        Promise.resolve(gov.onLoss(scope, kind)),
      settle: (scope: string, flow: string, billed: number) => Promise.resolve(gov.settle(scope, flow, billed)),
      forgive: (scope: string, flow: string, cost: number) => Promise.resolve(gov.forgive(scope, flow, cost)),
    }
    let attempts = 0
    const flaky = {
      stream: async (request: unknown) => {
        attempts += 1
        if (attempts === 1) throw new StubRequestError(504, "gateway timeout")
        return successInner().stream(request)
      },
    }
    const governed = new GovernedLLMAdapter(flaky, { caliber, scope: "s", flow: "f", tin, estimateCost: 400 })
    let stream: AsyncIterable<StubEvent> | undefined
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        stream = await governed.stream({ model: "m", messages: [] })
        break
      } catch (error) {
        if (!(error instanceof StubRequestError)) throw error
      }
    }
    if (!stream) throw new Error("the flaky stub never succeeded")
    for await (const _event of stream) {
      // drain
    }
    expect(attempts).toBe(2)
    expect(gov.stats("s")?.chargedTokens).toBe(604)
    expect(gov.stats("s")?.lossCount).toBe(1)
  })
})
