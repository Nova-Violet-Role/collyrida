import { describe, expect, test } from "bun:test"
import { LLMRequestError, MockLLMAdapter } from "@awesome-agent/agent-core"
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
    expect(
      cal.calls.filter((call) => call.op === "loss").map((call) => call.args),
    ).toEqual([["s", "rate-limit"]])
    expect(cal.calls.filter((call) => call.op === "settle")).toHaveLength(0)
  })
})
