// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { DefaultToolRegistry, LLMRequestError, MockLLMAdapter } from "@awesome-agent/agent-core"
import { createGovernedLoop } from "../src/caliber/adapter/governed-loop"

// RED: the loop composition for the awesome-agent-sdk merge (RRD-12).
//
// The loop is assembled user-side with governed `llm`: an inner adapter
// wrapped in `GovernedLLMAdapter`, with `RetryLLMAdapter` OUTSIDE it
// (RRD-5/RRD-6). Everything else is awesome defaults. No network: the
// mock answers, the governor records.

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

describe("createGovernedLoop", () => {
  test("runs one turn through the governed seam and settles the bill", async () => {
    const cal = fakeCaliber()
    const inner = new MockLLMAdapter().addResponse({
      text: "hello",
      usage: { inputTokens: 28, outputTokens: 576 },
    })
    const loop = createGovernedLoop({
      inner,
      caliber: cal,
      scope: "s",
      flow: "f",
      agent: { id: "t", name: "T", prompt: "P" },
    })
    const result = await loop.run("hi", "sess-1")
    expect(result.output).toBe("hello")
    expect(inner.requests).toHaveLength(1)
    expect(cal.calls.filter((call) => call.op === "pace")).toHaveLength(1)
    expect(cal.calls.filter((call) => call.op === "observe")).toHaveLength(1)
    const settled = cal.calls.filter((call) => call.op === "settle")
    expect(settled).toHaveLength(1)
    expect(settled[0]?.args).toEqual(["s", "f", 604])
  })

  test("a 429 surfaces as a loop error and reports rate-limit without settling", async () => {
    const cal = fakeCaliber()
    const inner = {
      stream: async (_request: unknown) => {
        throw new LLMRequestError(429, "slow down")
      },
    }
    const loop = createGovernedLoop({
      inner,
      caliber: cal,
      scope: "s",
      flow: "f",
      agent: { id: "t", name: "T", prompt: "P" },
      maxRetries: 0,
    })
    const result = await loop.run("hi", "sess-1")
    expect(result.success).toBe(false)
    expect(cal.calls.filter((call) => call.op === "pace")).toHaveLength(1)
    expect(
      cal.calls.filter((call) => call.op === "loss").map((call) => call.args),
    ).toEqual([["s", "rate-limit"]])
    expect(cal.calls.filter((call) => call.op === "settle")).toHaveLength(0)
  })

  test("a caller-registered tool runs through the factory with per-iteration charges", async () => {
    const cal = fakeCaliber()
    const inner = new MockLLMAdapter()
      .addResponse({
        toolCalls: [{ id: "1", name: "echo", args: { text: "hi" } }],
        usage: { inputTokens: 10, outputTokens: 5 },
      })
      .addResponse({ text: "done", usage: { inputTokens: 20, outputTokens: 7 } })
    const tools = new DefaultToolRegistry()
    tools.register({
      name: "echo",
      description: "echo the text back",
      parameters: { type: "object", properties: {} },
      execute: async (input) => ({ success: true, content: `echo:${input["text"]}` }),
    })
    const loop = createGovernedLoop({
      inner,
      caliber: cal,
      scope: "s",
      flow: "f",
      agent: { id: "t", name: "T", prompt: "P" },
      tools,
    })
    const result = await loop.run("go", "sess-2")
    expect(result.success).toBe(true)
    expect(result.output).toBe("done")
    expect(result.toolCalls).toHaveLength(1)
    // L4D-2 in the original language: loop iterations are independent
    // governed calls, so the total is the sum of per-call charges.
    expect(cal.calls.filter((call) => call.op === "pace")).toHaveLength(2)
    expect(
      cal.calls.filter((call) => call.op === "settle").map((call) => call.args),
    ).toEqual([
      ["s", "f", 15],
      ["s", "f", 27],
    ])
  })

  test("a statusCode-shaped 503 retries", async () => {
    // Hardened predicate: third-party shapes carry statusCode with an
    // arbitrary message, so the retry decision reads the field, not the text.
    const cal = fakeCaliber()
    let attempts = 0
    const inner = {
      stream: async (request: unknown) => {
        attempts += 1
        if (attempts === 1) {
          const err = new Error("Service Unavailable") as Error & { statusCode: number }
          err.statusCode = 503
          throw err
        }
        return new MockLLMAdapter().addResponse({ text: "recovered" }).stream(request)
      },
    }
    const loop = createGovernedLoop({
      inner,
      caliber: cal,
      scope: "s",
      flow: "f",
      agent: { id: "t", name: "T", prompt: "P" },
    })
    const result = await loop.run("hi", "sess-harden")
    expect(result.success).toBe(true)
    expect(result.output).toBe("recovered")
    expect(attempts).toBe(2)
  })

  test("a statusCode-shaped 400 never retries", async () => {
    const cal = fakeCaliber()
    let attempts = 0
    const inner = {
      stream: async (_request: unknown) => {
        attempts += 1
        const err = new Error("Bad Request") as Error & { statusCode: number }
        err.statusCode = 400
        throw err
      },
    }
    const loop = createGovernedLoop({
      inner,
      caliber: cal,
      scope: "s",
      flow: "f",
      agent: { id: "t", name: "T", prompt: "P" },
    })
    const result = await loop.run("hi", "sess-harden-400")
    expect(result.success).toBe(false)
    expect(attempts).toBe(1)
  })
})
