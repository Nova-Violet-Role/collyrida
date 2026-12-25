// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import type { PermissionRule } from "../src/caliber/agent/types"
import { globMatch, matchPermission } from "../src/caliber/agent/permissions"
import { AgentConfigBuilder } from "../src/caliber/agent/config"
import { DefaultSubagentRunner } from "../src/caliber/agent/subagent"
import { ConfigError } from "../src/caliber/errors"
import type { SubagentConfig } from "../src/caliber/agent/types"
import type { LoopResult, RunnableLoop } from "../src/caliber/loop/types"
import { AgenticLoop } from "../src/caliber/loop/loop"
import { MockLLMAdapter } from "./helpers/mock-adapter"
import { makeLoopConfig } from "./helpers/factories"

describe("globMatch", () => {
  test("exact match", () => {
    expect(globMatch("read", "read")).toBe(true)
    expect(globMatch("read", "write")).toBe(false)
  })

  test("wildcard star matches any chars", () => {
    expect(globMatch("execute_*", "execute_script")).toBe(true)
    expect(globMatch("execute_*", "execute_")).toBe(true)
    expect(globMatch("execute_*", "read")).toBe(false)
  })

  test("wildcard question matches single char", () => {
    expect(globMatch("rea?", "read")).toBe(true)
    expect(globMatch("rea?", "rea")).toBe(false)
    expect(globMatch("rea?", "reads")).toBe(false)
  })

  test("star matches everything", () => {
    expect(globMatch("*", "anything")).toBe(true)
    expect(globMatch("*", "")).toBe(true)
  })

  test("escapes regex special chars", () => {
    expect(globMatch("file.txt", "file.txt")).toBe(true)
    expect(globMatch("file.txt", "filextxt")).toBe(false)
  })
})

describe("matchPermission", () => {
  test("returns ask when no rules", () => {
    expect(matchPermission([], "read", "execute")).toBe("ask")
  })

  test("first matching rule wins", () => {
    const rules: PermissionRule[] = [
      { tool: "read", action: "*", decision: "deny" },
      { tool: "*", action: "*", decision: "allow" },
    ]
    expect(matchPermission(rules, "read", "execute")).toBe("deny")
  })

  test("falls through to wildcard", () => {
    const rules: PermissionRule[] = [
      { tool: "read", action: "*", decision: "deny" },
      { tool: "*", action: "*", decision: "allow" },
    ]
    expect(matchPermission(rules, "write", "execute")).toBe("allow")
  })

  test("returns ask when nothing matches", () => {
    const rules: PermissionRule[] = [
      { tool: "read", action: "delete", decision: "deny" },
    ]
    expect(matchPermission(rules, "write", "execute")).toBe("ask")
  })

  test("matches by action pattern", () => {
    const rules: PermissionRule[] = [
      { tool: "*", action: "delete*", decision: "deny" },
    ]
    expect(matchPermission(rules, "file", "delete_all")).toBe("deny")
    expect(matchPermission(rules, "file", "read")).toBe("ask")
  })
})

describe("matchPermissionNaive cross-check", () => {
  function naive(
    rules: PermissionRule[],
    tool: string,
    action: string,
  ): string {
    const hits = rules.filter(
      (r) => globMatch(r.tool, tool) && globMatch(r.action, action),
    )
    return hits.length === 0 ? "ask" : hits[0].decision
  }

  const battery: Array<{
    rules: PermissionRule[]
    tool: string
    action: string
  }> = [
    { rules: [], tool: "read", action: "execute" },
    {
      rules: [
        { tool: "read", action: "*", decision: "deny" },
        { tool: "*", action: "*", decision: "allow" },
      ],
      tool: "read",
      action: "execute",
    },
    {
      rules: [
        { tool: "read", action: "*", decision: "deny" },
        { tool: "*", action: "*", decision: "allow" },
      ],
      tool: "write",
      action: "execute",
    },
    {
      rules: [{ tool: "read", action: "delete", decision: "deny" }],
      tool: "write",
      action: "execute",
    },
    {
      rules: [{ tool: "*", action: "delete*", decision: "deny" }],
      tool: "file",
      action: "delete_all",
    },
    {
      rules: [{ tool: "*", action: "delete*", decision: "deny" }],
      tool: "file",
      action: "read",
    },
    {
      rules: [
        { tool: "admin_*", action: "*", decision: "ask" },
        { tool: "*", action: "*", decision: "allow" },
      ],
      tool: "admin_panel",
      action: "open",
    },
    {
      rules: [
        { tool: "a", action: "a", decision: "deny" },
        { tool: "b", action: "b", decision: "allow" },
        { tool: "*", action: "*", decision: "ask" },
      ],
      tool: "c",
      action: "c",
    },
  ]

  test("loop equals the naive spec on every sampled list", () => {
    for (const c of battery) {
      expect(matchPermission(c.rules, c.tool, c.action)).toBe(
        naive(c.rules, c.tool, c.action),
      )
    }
  })

  type BRule = { tb: boolean; ab: boolean; dec: string }

  function bmatch(rs: BRule[]): string {
    for (const r of rs) if (r.tb && r.ab) return r.dec
    return "ask"
  }

  function bmatchNaive(rs: BRule[]): string {
    const hits = rs.filter((r) => r.tb && r.ab)
    return hits.length === 0 ? "ask" : hits[0].dec
  }

  test("boolean loop equals boolean naive on all 157 short lists", () => {
    const decs = ["allow", "deny", "ask"]
    const shapes: BRule[] = []
    for (const tb of [true, false])
      for (const ab of [true, false])
        for (const dec of decs) shapes.push({ tb, ab, dec })
    const lists: BRule[][] = [
      [],
      ...shapes.map((s) => [s]),
      ...shapes.flatMap((r) => shapes.map((s) => [r, s])),
    ]
    expect(lists).toHaveLength(157)
    for (const rs of lists) expect(bmatch(rs)).toBe(bmatchNaive(rs))
  })
})

describe("AgentConfigBuilder", () => {
  test("builds config with required fields", () => {
    const config = new AgentConfigBuilder()
      .id("agent-1")
      .name("Test Agent")
      .prompt("You are helpful.")
      .build()
    expect(config.id).toBe("agent-1")
    expect(config.name).toBe("Test Agent")
    expect(config.prompt).toBe("You are helpful.")
  })

  test("applies defaults", () => {
    const config = new AgentConfigBuilder()
      .id("a1")
      .name("A")
      .prompt("P")
      .build()
    expect(config.temperature).toBe(0.7)
    expect(config.maxIterations).toBe(50)
  })

  test("overrides defaults", () => {
    const config = new AgentConfigBuilder()
      .id("a1")
      .name("A")
      .prompt("P")
      .temperature(0.3)
      .maxIterations(100)
      .build()
    expect(config.temperature).toBe(0.3)
    expect(config.maxIterations).toBe(100)
  })

  test("sets optional fields", () => {
    const config = new AgentConfigBuilder()
      .id("a1")
      .name("A")
      .prompt("P")
      .model("gpt-4o")
      .maxSteps(20)
      .tools(["read", "write"])
      .skills(["revit"])
      .permissions([{ tool: "*", action: "*", decision: "allow" }])
      .build()
    expect(config.model).toBe("gpt-4o")
    expect(config.maxSteps).toBe(20)
    expect(config.tools).toEqual(["read", "write"])
    expect(config.skills).toEqual(["revit"])
    expect(config.permissions).toHaveLength(1)
  })

  test("throws ConfigError when id missing", () => {
    expect(() =>
      new AgentConfigBuilder().name("A").prompt("P").build(),
    ).toThrow(ConfigError)
  })

  test("throws ConfigError when name missing", () => {
    expect(() =>
      new AgentConfigBuilder().id("a1").prompt("P").build(),
    ).toThrow(ConfigError)
  })

  test("throws ConfigError when prompt missing", () => {
    expect(() =>
      new AgentConfigBuilder().id("a1").name("A").build(),
    ).toThrow(ConfigError)
  })

  test("fluent API returns this", () => {
    const builder = new AgentConfigBuilder()
    expect(builder.id("a1")).toBe(builder)
    expect(builder.name("A")).toBe(builder)
    expect(builder.prompt("P")).toBe(builder)
    expect(builder.model("m")).toBe(builder)
    expect(builder.temperature(0.5)).toBe(builder)
    expect(builder.maxIterations(10)).toBe(builder)
    expect(builder.maxSteps(5)).toBe(builder)
    expect(builder.tools([])).toBe(builder)
    expect(builder.skills([])).toBe(builder)
    expect(builder.permissions([])).toBe(builder)
  })

  test("empty-string required fields throw in id/name/prompt order (RR-08)", () => {
    expect(() =>
      new AgentConfigBuilder().id("").name("A").prompt("P").build(),
    ).toThrow("AgentConfig requires id")
    expect(() =>
      new AgentConfigBuilder().id("a1").name("").prompt("P").build(),
    ).toThrow("AgentConfig requires name")
    expect(() =>
      new AgentConfigBuilder().id("a1").name("A").prompt("").build(),
    ).toThrow("AgentConfig requires prompt")
    expect(() => new AgentConfigBuilder().build()).toThrow(
      "AgentConfig requires id",
    )
  })

  test("whitespace-only required fields build (truthiness, not trimming)", () => {
    const config = new AgentConfigBuilder()
      .id(" ")
      .name(" ")
      .prompt(" ")
      .build()
    expect(config.id).toBe(" ")
  })

  test("zero overrides are kept, not defaulted (RR-08)", () => {
    const config = new AgentConfigBuilder()
      .id("a1")
      .name("A")
      .prompt("P")
      .temperature(0)
      .maxIterations(0)
      .build()
    expect(config.temperature).toBe(0)
    expect(config.maxIterations).toBe(0)
  })

  test("NaN temperature passes through unvalidated (measured RR-08)", () => {
    const config = new AgentConfigBuilder()
      .id("a1")
      .name("A")
      .prompt("P")
      .temperature(Number.NaN)
      .build()
    expect(Number.isNaN(config.temperature)).toBe(true)
  })
})

function makeSubLoopResult(overrides?: Partial<LoopResult>): LoopResult {
  return {
    success: true,
    output: "done",
    iterations: 3,
    totalTokens: { input: 100, output: 50 },
    toolCalls: [],
    messages: [],
    finishReason: "complete",
    ...overrides,
  }
}

function makeSubConfig(overrides?: Partial<SubagentConfig>): SubagentConfig {
  return {
    agent: { id: "sub", name: "Sub", prompt: "Do stuff" },
    task: "test task",
    parentSessionId: "parent-1",
    ...overrides,
  }
}

describe("DefaultSubagentRunner", () => {
  test("spawns a subagent and returns result", async () => {
    const mockLoop: RunnableLoop = {
      run: async () => makeSubLoopResult(),
    }

    const runner = new DefaultSubagentRunner(() => mockLoop)
    const result = await runner.spawn(makeSubConfig())

    expect(result.success).toBe(true)
    expect(result.output).toBe("done")
    expect(result.tokenUsage).toEqual({ input: 100, output: 50 })
    expect(result.iterations).toBe(3)
  })

  test("passes task and sessionId to loop", async () => {
    let capturedInput = ""
    let capturedSessionId = ""

    const mockLoop: RunnableLoop = {
      run: async (input, sessionId) => {
        capturedInput = input as string
        capturedSessionId = sessionId
        return makeSubLoopResult()
      },
    }

    const runner = new DefaultSubagentRunner(() => mockLoop)
    await runner.spawn(makeSubConfig({ task: "my task" }))

    expect(capturedInput).toBe("my task")
    expect(capturedSessionId).toMatch(/^sub:parent-1:/)
  })

  test("propagates parent abort signal", async () => {
    const parentController = new AbortController()
    let receivedSignal: AbortSignal | undefined

    const mockLoop: RunnableLoop = {
      run: (_input, _sessionId, options) =>
        new Promise<LoopResult>((resolve) => {
          receivedSignal = options?.abort
          options?.abort?.addEventListener(
            "abort",
            () =>
              resolve(
                makeSubLoopResult({ success: false, finishReason: "cancelled" }),
              ),
            { once: true },
          )
        }),
    }

    const runner = new DefaultSubagentRunner(() => mockLoop)
    const pending = runner.spawn(makeSubConfig({ abort: parentController.signal }))
    parentController.abort()
    const result = await pending

    expect(receivedSignal).toBeDefined()
    expect(receivedSignal!.aborted).toBe(true)
    expect(result.success).toBe(false)
  })

  test("spawns parallel subagents", async () => {
    const results = [
      makeSubLoopResult({ output: "result-a" }),
      makeSubLoopResult({ output: "result-b" }),
    ]
    let callIndex = 0

    const runner = new DefaultSubagentRunner(() => ({
      run: async () => results[callIndex++],
    }))

    const parallel = await runner.spawnParallel([
      makeSubConfig({ task: "task-a" }),
      makeSubConfig({ task: "task-b" }),
    ])

    expect(parallel).toHaveLength(2)
    expect(parallel[0].output).toBe("result-a")
    expect(parallel[1].output).toBe("result-b")
  })

  test("handles loop failure", async () => {
    const mockLoop: RunnableLoop = {
      run: async () =>
        makeSubLoopResult({
          success: false,
          output: "error occurred",
          finishReason: "error",
        }),
    }

    const runner = new DefaultSubagentRunner(() => mockLoop)
    const result = await runner.spawn(makeSubConfig())

    expect(result.success).toBe(false)
    expect(result.output).toBe("error occurred")
  })
})

describe("proof-derived subagent shape", () => {
  test("result carries exactly the four projected fields", async () => {
    const mockLoop: RunnableLoop = {
      run: async () => makeSubLoopResult(),
    }

    const runner = new DefaultSubagentRunner(() => mockLoop)
    const result = await runner.spawn(makeSubConfig())

    expect(Object.keys(result).sort()).toEqual([
      "iterations",
      "output",
      "success",
      "tokenUsage",
    ])
  })

  test("timeout fires the abort the loop sees", async () => {
    const mockLoop: RunnableLoop = {
      run: async (_input, _sessionId, options) => {
        await new Promise<void>((resolve) => {
          if (options?.abort?.aborted) {
            resolve()
          } else {
            options?.abort?.addEventListener("abort", () => resolve(), { once: true })
          }
        })
        return makeSubLoopResult({ output: "aborted-ok" })
      },
    }

    const runner = new DefaultSubagentRunner(() => mockLoop)
    const result = await runner.spawn(makeSubConfig({ timeout: 10 }))

    expect(result.output).toBe("aborted-ok")
  })
})

describe("globMatch pathological patterns and newline semantics (RR-07)", () => {
  test("many-star non-match resolves fast with the right answer", () => {
    const start = performance.now()
    expect(globMatch("*a*a*a*a*a*a*a*a*a*a*b", "a".repeat(45))).toBe(false)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  test("many-star match resolves fast with the right answer", () => {
    const start = performance.now()
    expect(globMatch("*a*a*a*a*a*b", `${"a".repeat(40)}b`)).toBe(true)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  test("wildcards do not match line terminators, literals do", () => {
    expect(globMatch("*", "a\nb")).toBe(false)
    expect(globMatch("?", "\n")).toBe(false)
    expect(globMatch("a?b", "a\nb")).toBe(false)
    expect(globMatch("a*b", "a\nb")).toBe(false)
    expect(globMatch("a\nb", "a\nb")).toBe(true)
    expect(globMatch("*", "a\rb")).toBe(false)
  })

  test("long values match without starvation", () => {
    expect(globMatch("*tail", `${"x".repeat(5000)}tail`)).toBe(true)
    expect(globMatch("*tail", "x".repeat(5000))).toBe(false)
  })
})

describe("subagent races (RR-16)", () => {
  test("parent abort listener is removed when spawn settles", async () => {
    const parent = new AbortController()
    let captured: AbortSignal | undefined
    const loop: RunnableLoop = {
      run: async (_input, _sessionId, options) => {
        captured = options?.abort
        return makeSubLoopResult()
      },
    }
    const runner = new DefaultSubagentRunner(() => loop)
    await runner.spawn(makeSubConfig({ abort: parent.signal }))
    parent.abort()
    expect(captured?.aborted).toBe(false)
  })

  test("timeout wins over a loop that settles only on abort", async () => {
    const loop: RunnableLoop = {
      run: (_input, _sessionId, options) =>
        new Promise<LoopResult>((resolve) => {
          const signal = options?.abort
          if (signal?.aborted) {
            resolve(makeSubLoopResult({ success: false, finishReason: "cancelled" }))
            return
          }
          signal?.addEventListener(
            "abort",
            () =>
              resolve(makeSubLoopResult({ success: false, finishReason: "cancelled" })),
            { once: true },
          )
        }),
    }
    const runner = new DefaultSubagentRunner(() => loop)
    const start = performance.now()
    const result = await runner.spawn(makeSubConfig({ timeout: 15 }))
    expect(result.success).toBe(false)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  test("completion clears the timeout timer", async () => {
    let captured: AbortSignal | undefined
    const loop: RunnableLoop = {
      run: async (_input, _sessionId, options) => {
        captured = options?.abort
        return makeSubLoopResult()
      },
    }
    const runner = new DefaultSubagentRunner(() => loop)
    await runner.spawn(makeSubConfig({ timeout: 20 }))
    await new Promise((r) => setTimeout(r, 50))
    expect(captured?.aborted).toBe(false)
  })

  test("timeout of zero disables the timer", async () => {
    const loop: RunnableLoop = {
      run: async () => {
        await new Promise((r) => setTimeout(r, 30))
        return makeSubLoopResult()
      },
    }
    const runner = new DefaultSubagentRunner(() => loop)
    const result = await runner.spawn(makeSubConfig({ timeout: 0 }))
    expect(result.success).toBe(true)
  })

  test("pre-aborted parent signal reaches the loop aborted", async () => {
    const parent = new AbortController()
    parent.abort()
    let seenAborted: boolean | undefined
    const loop: RunnableLoop = {
      run: async (_input, _sessionId, options) => {
        seenAborted = options?.abort?.aborted
        return makeSubLoopResult({ success: false })
      },
    }
    const runner = new DefaultSubagentRunner(() => loop)
    await runner.spawn(makeSubConfig({ abort: parent.signal }))
    expect(seenAborted).toBe(true)
  })

  test("spawns a real loop end to end", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "subagent finished" })
    const runner = new DefaultSubagentRunner(
      () => new AgenticLoop(makeLoopConfig(llm)),
    )
    const result = await runner.spawn(makeSubConfig())
    expect(result.success).toBe(true)
    expect(result.output).toBe("subagent finished")
    expect(result.iterations).toBe(1)
  })
})
