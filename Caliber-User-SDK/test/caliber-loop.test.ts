// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { createInitialState, transition } from "../src/caliber/loop/state"
import { thinkPhase } from "../src/caliber/loop/think"
import { gatherPhase } from "../src/caliber/loop/gather"
import { executePhase } from "../src/caliber/loop/execute"
import { verifyPhase } from "../src/caliber/loop/verify"
import { AgenticLoop } from "../src/caliber/loop/loop"
import { LoopPhase } from "../src/caliber/loop/types"
import type {
  LoopConfig,
  LoopEvent,
  LoopState,
  ToolCallLog,
} from "../src/caliber/loop/types"
import { MockLLMAdapter } from "./helpers/mock-adapter.js"
import { DefaultLLMStream } from "../src/caliber/llm/stream"
import { DefaultHookManager } from "../src/caliber/hook/manager.js"
import { DefaultToolRegistry } from "../src/caliber/tool/registry.js"
import { DefaultToolExecutor } from "../src/caliber/tool/executor.js"
import { DefaultSkillRegistry } from "../src/caliber/skill/registry.js"
import { DefaultSkillDetector } from "../src/caliber/skill/detector.js"
import { HookEvent } from "../src/caliber/hook/types.js"
import { LLMBlockedError } from "../src/caliber/errors.js"
import type { Message } from "../src/caliber/llm/types.js"
import type { ToolCall, Tool } from "../src/caliber/tool/types.js"
import {
  makeAgent,
  makeTool,
  makeLoopConfig,
  makeMemoryStore,
  makeMemoryEntry,
  makeMCPClient,
} from "./helpers/factories.js"

describe("createInitialState", () => {
  test("creates state with correct defaults", () => {
    const state = createInitialState(50)

    expect(state.phase).toBe(LoopPhase.Idle)
    expect(state.iteration).toBe(0)
    expect(state.maxIterations).toBe(50)
    expect(state.tokenUsage).toEqual({ input: 0, output: 0 })
    expect(state.toolCallCount).toBe(0)
    expect(state.blocked).toBe(false)
    expect(state.error).toBeUndefined()
  })
})

describe("transition", () => {
  test("next_phase changes phase", () => {
    const next = transition(createInitialState(10), {
      type: "next_phase",
      phase: LoopPhase.Thinking,
    })
    expect(next.phase).toBe(LoopPhase.Thinking)
    expect(next.iteration).toBe(0)
  })

  test("increment_iteration bumps by 1", () => {
    const next = transition(createInitialState(10), {
      type: "increment_iteration",
    })
    expect(next.iteration).toBe(1)

    const next2 = transition(next, { type: "increment_iteration" })
    expect(next2.iteration).toBe(2)
  })

  test("add_tokens accumulates usage", () => {
    const next = transition(createInitialState(10), {
      type: "add_tokens",
      usage: { input: 100, output: 50 },
    })
    expect(next.tokenUsage).toEqual({ input: 100, output: 50 })

    const next2 = transition(next, {
      type: "add_tokens",
      usage: { input: 200, output: 100 },
    })
    expect(next2.tokenUsage).toEqual({ input: 300, output: 150 })
  })

  test("add_tool_calls accumulates count", () => {
    const next = transition(createInitialState(10), {
      type: "add_tool_calls",
      count: 3,
    })
    expect(next.toolCallCount).toBe(3)

    const next2 = transition(next, { type: "add_tool_calls", count: 2 })
    expect(next2.toolCallCount).toBe(5)
  })

  test("set_blocked sets blocked plus reason", () => {
    const next = transition(createInitialState(10), {
      type: "set_blocked",
      reason: "Permission denied",
    })
    expect(next.blocked).toBe(true)
    expect(next.error).toBe("Permission denied")
  })

  test("set_error sets error phase plus message", () => {
    const next = transition(createInitialState(10), {
      type: "set_error",
      error: "LLM call failed",
    })
    expect(next.phase).toBe(LoopPhase.Error)
    expect(next.error).toBe("LLM call failed")
  })

  test("reset_blocked clears blocked plus error", () => {
    const blocked = transition(createInitialState(10), {
      type: "set_blocked",
      reason: "test",
    })
    const next = transition(blocked, { type: "reset_blocked" })
    expect(next.blocked).toBe(false)
    expect(next.error).toBeUndefined()
  })

  test("does not mutate original state", () => {
    const before = createInitialState(10)
    transition(before, { type: "increment_iteration" })
    expect(before.iteration).toBe(0)
  })

  test("a sequence accumulates iterations, tokens, and calls", () => {
    const acts = [
      { type: "increment_iteration" },
      { type: "add_tokens", usage: { input: 100, output: 50 } },
      { type: "add_tool_calls", count: 3 },
      { type: "increment_iteration" },
      { type: "add_tokens", usage: { input: 200, output: 100 } },
      { type: "add_tool_calls", count: 2 },
    ] as const
    let s = createInitialState(10)
    for (const a of acts) s = transition(s, a as never)
    expect(s.iteration).toBe(2)
    expect(s.tokenUsage).toEqual({ input: 300, output: 150 })
    expect(s.toolCallCount).toBe(5)
  })

  test("a trailing reset always unblocks", () => {
    let s = createInitialState(10)
    s = transition(s, { type: "set_blocked", reason: "denied" })
    s = transition(s, { type: "increment_iteration" })
    s = transition(s, { type: "reset_blocked" })
    expect(s.blocked).toBe(false)
    expect(s.error).toBeUndefined()
  })

  test("sequences never move the iteration cap", () => {
    let s = createInitialState(7)
    s = transition(s, { type: "increment_iteration" })
    s = transition(s, { type: "set_error", error: "boom" })
    s = transition(s, { type: "next_phase", phase: LoopPhase.Done })
    expect(s.maxIterations).toBe(7)
  })
})

function makeThinkState(overrides?: Partial<LoopState>): LoopState {
  return {
    phase: LoopPhase.Thinking,
    iteration: 1,
    maxIterations: 10,
    tokenUsage: { input: 0, output: 0 },
    toolCallCount: 0,
    blocked: false,
    ...overrides,
  }
}

function makeThinkConfig(
  llm: MockLLMAdapter,
  overrides?: Partial<LoopConfig>,
): LoopConfig {
  return makeLoopConfig(llm, overrides)
}

function noopEmit(_event: LoopEvent): void {}

describe("thinkPhase", () => {
  test("returns text from LLM stream", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Hello world" })

    const result = await thinkPhase(
      makeThinkConfig(llm),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    expect(result.text).toBe("Hello world")
    expect(result.finishReason).toBe("stop")
  })

  test("returns tool calls from LLM stream", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "read", args: { path: "/a" } }],
    })

    const result = await thinkPhase(
      makeThinkConfig(llm),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    expect(result.toolCalls).toHaveLength(1)
    expect(result.toolCalls[0].name).toBe("read")
    expect(result.toolCalls[0].args).toEqual({ path: "/a" })
    expect(result.finishReason).toBe("tool_calls")
  })

  test("emits text:delta events", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Hi" })

    const events: LoopEvent[] = []
    await thinkPhase(
      makeThinkConfig(llm),
      (e) => events.push(e),
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    const deltas = events.filter((e) => e.type === "text:delta")
    expect(deltas).toHaveLength(1)
    expect(deltas[0].type === "text:delta" && deltas[0].text).toBe("Hi")
  })

  test("sends tool definitions to LLM", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "ok" })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read_file"))
    tools.register(makeTool("write_file"))

    await thinkPhase(
      makeThinkConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    const request = llm.requests[0]
    expect(request.tools).toHaveLength(2)
    expect(request.tools![0].name).toBe("read_file")
    expect(request.tools![1].name).toBe("write_file")
  })

  test("sends empty tools when forceNoTools is true", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "plan" })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read_file"))

    await thinkPhase(
      makeThinkConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
      true,
    )

    const request = llm.requests[0]
    expect(request.tools).toHaveLength(0)
  })

  test("disables tools when iteration exceeds maxSteps", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "final" })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read"))

    const state = makeThinkState({ iteration: 6, maxIterations: 10 })
    const agent = makeAgent({ maxSteps: 5 })

    await thinkPhase(
      makeThinkConfig(llm, {
        agent,
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
      noopEmit,
      "system",
      [],
      state,
      "s1",
    )

    const request = llm.requests[0]
    expect(request.tools).toHaveLength(0)
  })

  test("PreLLMCall hook can block the call", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "should not reach" })

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "blocker",
      event: HookEvent.PreLLMCall,
      handler: async () => ({ action: "block" as const, reason: "rate limit" }),
    })

    try {
      await thinkPhase(
        makeThinkConfig(llm, { hooks }),
        noopEmit,
        "system",
        [],
        makeThinkState(),
        "s1",
      )
      expect.unreachable("should have thrown")
    } catch (e) {
      expect(e).toBeInstanceOf(LLMBlockedError)
      expect((e as LLMBlockedError).reason).toBe("rate limit")
    }
  })

  test("PreLLMCall hook can modify request", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "modified" })

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "modifier",
      event: HookEvent.PreLLMCall,
      handler: async (payload) => {
        const original = payload.data.request
        return {
          action: "modify" as const,
          data: {
            request: { ...original, temperature: 0.1 },
          },
        }
      },
    })

    await thinkPhase(
      makeThinkConfig(llm, { hooks }),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    expect(llm.requests[0].temperature).toBe(0.1)
  })

  test("uses default model and temperature from agent config", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "ok" })

    const agent = makeAgent({ model: "gpt-4o", temperature: 0.3 })
    await thinkPhase(
      makeThinkConfig(llm, { agent }),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    expect(llm.requests[0].model).toBe("gpt-4o")
    expect(llm.requests[0].temperature).toBe(0.3)
  })

  test("returns usage from LLM stream", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      text: "ok",
      usage: { inputTokens: 100, outputTokens: 50 },
    })

    const result = await thinkPhase(
      makeThinkConfig(llm),
      noopEmit,
      "system",
      [],
      makeThinkState(),
      "s1",
    )

    expect(result.usage.inputTokens).toBe(100)
    expect(result.usage.outputTokens).toBe(50)
  })
})

function makeGatherConfig(overrides?: Partial<LoopConfig>): LoopConfig {
  const llm = new MockLLMAdapter()
  return makeLoopConfig(llm, overrides)
}

describe("gatherPhase", () => {
  test("builds system prompt with agent prompt", async () => {
    const config = makeGatherConfig({
      agent: makeAgent({ prompt: "You are a coding assistant." }),
    })

    const result = await gatherPhase(config, "hello")

    expect(result).toContain("You are a coding assistant.")
  })

  test("detects skills and injects skill prompts", async () => {
    const skills = new DefaultSkillRegistry()
    skills.register({
      name: "revit",
      description: "Revit BIM skill",
      triggers: [{ type: "keyword", keyword: "wall" }],
    })

    const config = makeGatherConfig({
      skills,
      skillDetector: new DefaultSkillDetector(),
      skillLoader: {
        loadPrompt: async (name) => `<${name}-skill-content>`,
      },
    })

    const result = await gatherPhase(config, "create a wall")

    expect(result).toContain("revit-skill-content")
  })

  test("detects child skills and injects both prompts", async () => {
    const skills = new DefaultSkillRegistry()
    skills.register({
      name: "revit",
      description: "Revit skill",
      triggers: [{ type: "keyword", keyword: "wall" }],
      children: [
        {
          name: "revit-placement",
          description: "Placement sub-skill",
          triggers: [{ type: "keyword", keyword: "wall" }],
        },
      ],
    })

    const loaded: string[] = []
    const config = makeGatherConfig({
      skills,
      skillDetector: new DefaultSkillDetector(),
      skillLoader: {
        loadPrompt: async (name) => {
          loaded.push(name)
          return `<${name}>`
        },
      },
    })

    await gatherPhase(config, "create a wall")

    expect(loaded).toContain("revit")
    expect(loaded).toContain("revit-placement")
  })

  test("retrieves memory and passes as sections", async () => {
    const entry = makeMemoryEntry({ content: "User prefers TypeScript" })
    const memory = makeMemoryStore([entry])

    const config = makeGatherConfig({ memory })
    const result = await gatherPhase(config, "TypeScript")

    expect(result).toContain("User prefers TypeScript")
  })

  test("skips memory sections when search returns empty", async () => {
    const memory = makeMemoryStore([])

    const config = makeGatherConfig({ memory })
    const result = await gatherPhase(config, "nothing")

    expect(typeof result).toBe("string")
    expect(result).toContain("You are a test assistant.")
  })

  test("injects approved plan into agent prompt", async () => {
    const config = makeGatherConfig({
      approvedPlan: "Step 1: Read\nStep 2: Write",
    })

    const result = await gatherPhase(config, "go")

    expect(result).toContain("<approved-plan>")
    expect(result).toContain("Step 1: Read")
    expect(result).toContain("Step 2: Write")
    expect(result).toContain("Follow the approved plan above")
  })

  test("works without optional dependencies", async () => {
    const config = makeGatherConfig()

    const result = await gatherPhase(config, "hello")

    expect(typeof result).toBe("string")
    expect(result).toContain("You are a test assistant.")
  })

  test("does not inject skill prompts when skillDetector finds no match", async () => {
    const skills = new DefaultSkillRegistry()
    skills.register({
      name: "revit",
      description: "Revit",
      triggers: [{ type: "keyword", keyword: "wall" }],
    })

    const config = makeGatherConfig({
      skills,
      skillDetector: new DefaultSkillDetector(),
      skillLoader: {
        loadPrompt: async () => "<should-not-appear>",
      },
    })

    const result = await gatherPhase(config, "unrelated input")

    expect(result).not.toContain("should-not-appear")
  })
})

function makeExecuteConfig(
  registeredTools: Tool[] = [],
  overrides?: Partial<LoopConfig>,
): LoopConfig {
  const tools = new DefaultToolRegistry()
  for (const t of registeredTools) {
    tools.register(t)
  }
  const llm = new MockLLMAdapter()
  return makeLoopConfig(llm, {
    tools,
    executor: new DefaultToolExecutor(tools),
    ...overrides,
  })
}

function makeToolCall(overrides?: Partial<ToolCall>): ToolCall {
  return {
    id: "tc1",
    name: "echo",
    args: { msg: "test" },
    ...overrides,
  }
}

describe("executePhase", () => {
  test("adds assistant message with text and tool calls to history", async () => {
    const messages: Message[] = []
    const config = makeExecuteConfig([makeTool("echo")])

    await executePhase(
      config,
      noopEmit,
      "I'll run echo",
      [makeToolCall()],
      messages,
      [],
      "s1",
    )

    const assistant = messages.find((m) => m.role === "assistant")
    expect(assistant).toBeDefined()
    if (assistant?.role === "assistant") {
      expect(assistant.content).toHaveLength(2)
      expect(assistant.content[0].type).toBe("text")
      expect(assistant.content[1].type).toBe("tool_call")
    }
  })

  test("adds tool result messages to history", async () => {
    const messages: Message[] = []
    const config = makeExecuteConfig([makeTool("echo", "hello")])

    await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall()],
      messages,
      [],
      "s1",
    )

    const toolMsg = messages.find((m) => m.role === "tool")
    expect(toolMsg).toBeDefined()
    if (toolMsg?.role === "tool") {
      expect(toolMsg.toolCallId).toBe("tc1")
      expect(toolMsg.content).toBe("hello")
      expect(toolMsg.isError).toBe(false)
    }
  })

  test("emits tool:start and tool:end events", async () => {
    const events: LoopEvent[] = []
    const config = makeExecuteConfig([makeTool("echo")])

    await executePhase(
      config,
      (e) => events.push(e),
      "",
      [makeToolCall()],
      [],
      [],
      "s1",
    )

    const start = events.find((e) => e.type === "tool:start")
    expect(start).toBeDefined()
    if (start?.type === "tool:start") {
      expect(start.name).toBe("echo")
      expect(start.callId).toBe("tc1")
    }

    const end = events.find((e) => e.type === "tool:end")
    expect(end).toBeDefined()
    if (end?.type === "tool:end") {
      expect(end.result.success).toBe(true)
      expect(end.result.content).toBe("ok")
    }
  })

  test("logs tool calls to toolCallLogs", async () => {
    const logs: ToolCallLog[] = []
    const config = makeExecuteConfig([makeTool("echo", "result-text")])

    await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall()],
      [],
      logs,
      "s1",
    )

    expect(logs).toHaveLength(1)
    expect(logs[0].name).toBe("echo")
    expect(logs[0].args).toEqual({ msg: "test" })
    expect(logs[0].result).toBe("result-text")
    expect(logs[0].error).toBeUndefined()
  })

  test("logs error for failed tool execution", async () => {
    const logs: ToolCallLog[] = []
    const config = makeExecuteConfig([makeTool("fail", "something broke", false)])

    await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall({ name: "fail" })],
      [],
      logs,
      "s1",
    )

    expect(logs[0].error).toBe("something broke")
    expect(logs[0].result).toBeUndefined()
  })

  test("PreToolUse hook can block execution", async () => {
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "blocker",
      event: HookEvent.PreToolUse,
      handler: async () => ({
        action: "block" as const,
        reason: "forbidden tool",
      }),
    })

    const messages: Message[] = []
    const config = makeExecuteConfig([makeTool("echo")], { hooks })

    const result = await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall()],
      messages,
      [],
      "s1",
    )

    expect(result.blocked).toBe(true)

    const blocked = messages.find(
      (m) => m.role === "tool" && m.content.includes("Blocked"),
    )
    expect(blocked).toBeDefined()
    if (blocked?.role === "tool") {
      expect(blocked.isError).toBe(true)
    }
  })

  test("PreToolUse hook can modify args", async () => {
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "modifier",
      event: HookEvent.PreToolUse,
      handler: async () => ({
        action: "modify" as const,
        data: { args: { msg: "modified" } },
      }),
    })

    let receivedArgs: Record<string, unknown> = {}
    const tool: Tool = {
      name: "echo",
      description: "Echo",
      parameters: { type: "object" },
      execute: async (args) => {
        receivedArgs = args
        return { success: true, content: "ok" }
      },
    }

    const config = makeExecuteConfig([tool], { hooks })
    await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall()],
      [],
      [],
      "s1",
    )

    expect(receivedArgs).toEqual({ msg: "modified" })
  })

  test("executes multiple tool calls", async () => {
    const logs: ToolCallLog[] = []
    const config = makeExecuteConfig([
      makeTool("read", "file content"),
      makeTool("write", "written"),
    ])

    await executePhase(
      config,
      noopEmit,
      "",
      [
        makeToolCall({ id: "tc1", name: "read", args: { path: "/a" } }),
        makeToolCall({ id: "tc2", name: "write", args: { path: "/b" } }),
      ],
      [],
      logs,
      "s1",
    )

    expect(logs).toHaveLength(2)
    expect(logs[0].name).toBe("read")
    expect(logs[1].name).toBe("write")
  })

  test("omits text part from assistant message when empty", async () => {
    const messages: Message[] = []
    const config = makeExecuteConfig([makeTool("echo")])

    await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall()],
      messages,
      [],
      "s1",
    )

    const assistant = messages.find((m) => m.role === "assistant")
    if (assistant?.role === "assistant") {
      expect(assistant.content).toHaveLength(1)
      expect(assistant.content[0].type).toBe("tool_call")
    }
  })

  test("returns blocked:false on successful execution", async () => {
    const config = makeExecuteConfig([makeTool("echo")])

    const result = await executePhase(
      config,
      noopEmit,
      "",
      [makeToolCall()],
      [],
      [],
      "s1",
    )

    expect(result.blocked).toBe(false)
  })
})

function makeVerifyConfig(overrides?: Partial<LoopConfig>): LoopConfig {
  const llm = new MockLLMAdapter()
  return makeLoopConfig(llm, overrides)
}

describe("verifyPhase", () => {
  test("returns false (stop loop) when no hooks registered", async () => {
    const config = makeVerifyConfig()

    const shouldContinue = await verifyPhase(config, "output", "stop", "s1")

    expect(shouldContinue).toBe(false)
  })

  test("returns false when hook action is continue", async () => {
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "observer",
      event: HookEvent.Stop,
      handler: async () => ({ action: "continue" as const }),
    })

    const config = makeVerifyConfig({ hooks })
    const shouldContinue = await verifyPhase(config, "output", "stop", "s1")

    expect(shouldContinue).toBe(false)
  })

  test("returns true (continue loop) when hook blocks exit", async () => {
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "force-continue",
      event: HookEvent.Stop,
      handler: async () => ({
        action: "block" as const,
        reason: "not done yet",
      }),
    })

    const config = makeVerifyConfig({ hooks })
    const shouldContinue = await verifyPhase(config, "partial", "stop", "s1")

    expect(shouldContinue).toBe(true)
  })

  test("dispatches Stop event with correct payload", async () => {
    let receivedOutput = ""
    let receivedReason = ""

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "spy",
      event: HookEvent.Stop,
      handler: async (payload) => {
        receivedOutput = payload.data.output
        receivedReason = payload.data.finishReason
        return { action: "continue" as const }
      },
    })

    const config = makeVerifyConfig({ hooks })
    await verifyPhase(config, "final answer", "stop", "s1")

    expect(receivedOutput).toBe("final answer")
    expect(receivedReason).toBe("stop")
  })

  test("handles tool_calls finish reason", async () => {
    let receivedReason = ""

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "spy",
      event: HookEvent.Stop,
      handler: async (payload) => {
        receivedReason = payload.data.finishReason
        return { action: "continue" as const }
      },
    })

    const config = makeVerifyConfig({ hooks })
    await verifyPhase(config, "", "tool_calls", "s1")

    expect(receivedReason).toBe("tool_calls")
  })
})

describe("proof-derived step checks", () => {
  test("tools stay on exactly at the step boundary", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "ok" })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read"))

    const state = makeThinkState({ iteration: 5, maxIterations: 10 })
    const agent = makeAgent({ maxSteps: 5 })

    await thinkPhase(
      makeThinkConfig(llm, {
        agent,
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
      noopEmit,
      "system",
      [],
      state,
      "s1",
    )

    expect(llm.requests[0].tools).toHaveLength(1)
  })

  test("gather extracts text from array input and skips images", async () => {
    const config = makeGatherConfig()

    const result = await gatherPhase(config, [
      { type: "text", text: "hello" },
      { type: "image_url", image_url: { url: "https://x/y.png" } },
    ])

    expect(result).toContain("You are a test assistant.")
  })
})

describe("AgenticLoop", () => {
  test("completes with text-only response", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Hello! How can I help?" })

    const loop = new AgenticLoop(makeLoopConfig(llm))
    const result = await loop.run("hi", "session-1")

    expect(result.success).toBe(true)
    expect(result.output).toBe("Hello! How can I help?")
    expect(result.finishReason).toBe("complete")
    expect(result.iterations).toBe(1)
  })

  test("executes tool calls then completes", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "echo", args: { msg: "test" } }],
    })
    llm.addResponse({ text: "Done! I ran the tool." })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("echo", "echo result"))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )
    const result = await loop.run("run echo", "session-1")

    expect(result.success).toBe(true)
    expect(result.output).toBe("Done! I ran the tool.")
    expect(result.iterations).toBe(2)
    expect(result.toolCalls).toHaveLength(1)
    expect(result.toolCalls[0].name).toBe("echo")
  })

  test("respects maxIterations", async () => {
    const llm = new MockLLMAdapter()
    for (let i = 0; i < 5; i++) {
      llm.addResponse({
        toolCalls: [{ id: `tc${i}`, name: "echo", args: {} }],
      })
    }

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("echo"))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        agent: makeAgent({ maxIterations: 3 }),
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )

    const result = await loop.run("keep going", "session-1")

    expect(result.finishReason).toBe("max_iterations")
    expect(result.iterations).toBe(3)
  })

  test("handles abort signal", async () => {
    const controller = new AbortController()
    controller.abort()

    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "should not reach" })

    const loop = new AgenticLoop(makeLoopConfig(llm))
    const result = await loop.run("hi", "session-1", {
      abort: controller.signal,
    })

    expect(result.finishReason).toBe("cancelled")
    expect(result.success).toBe(false)
  })

  test("emits events via onEvent callback", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "hi" })

    const events: LoopEvent[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        onEvent: (e) => events.push(e),
      }),
    )

    await loop.run("test", "session-1")

    const types = events.map((e) => e.type)
    expect(types).toContain("phase:change")
    expect(types).toContain("text:delta")
    expect(types).toContain("iteration:end")
    expect(types).toContain("done")
  })

  test("handles LLM error gracefully", async () => {
    const llm = new MockLLMAdapter()

    const events: LoopEvent[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        onEvent: (e) => events.push(e),
      }),
    )

    const result = await loop.run("hi", "session-1")

    expect(result.finishReason).toBe("error")
    expect(result.success).toBe(false)
    expect(events.some((e) => e.type === "error")).toBe(true)
  })

  test("tracks token usage across iterations", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      text: "step 1",
      toolCalls: [{ id: "tc1", name: "echo", args: {} }],
      usage: { inputTokens: 100, outputTokens: 50 },
      finishReason: "tool_calls",
    })
    llm.addResponse({
      text: "step 2",
      usage: { inputTokens: 200, outputTokens: 100 },
    })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("echo"))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )
    const result = await loop.run("test", "session-1")

    expect(result.totalTokens.input).toBe(300)
    expect(result.totalTokens.output).toBe(150)
  })

  test("skill detection injects skill prompt into context", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "I'll help with Revit." })

    const skillReg = new DefaultSkillRegistry()
    skillReg.register({
      name: "revit",
      description: "Revit skill",
      triggers: [{ type: "keyword", keyword: "wall" }],
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        skills: skillReg,
        skillDetector: new DefaultSkillDetector(),
        skillLoader: {
          loadPrompt: async (name) => `<${name} instructions>`,
        },
      }),
    )

    await loop.run("create a wall", "session-1")

    const request = llm.requests[0]
    expect(request.systemPrompt).toContain("revit instructions")
  })
})

describe("Plan Mode", () => {
  test("returns plan_pending when planMode is true", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Step 1: Read files\nStep 2: Analyze\nStep 3: Report" })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, { planMode: true }),
    )
    const result = await loop.run("Analyze the codebase", "session-1")

    expect(result.finishReason).toBe("plan_pending")
    expect(result.output).toContain("Step 1")
    expect(result.output).toContain("Step 2")
    expect(result.iterations).toBe(0)
  })

  test("emits plan:ready event", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "My plan is..." })

    const events: LoopEvent[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        planMode: true,
        onEvent: (e) => events.push(e),
      }),
    )
    await loop.run("Do something", "session-1")

    const planEvent = events.find((e) => e.type === "plan:ready")
    expect(planEvent).toBeDefined()
    if (planEvent?.type === "plan:ready") {
      expect(planEvent.plan).toBe("My plan is...")
    }
  })

  test("sends no tools to LLM during planning", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Plan without tools" })

    const tools = new DefaultToolRegistry()
    tools.register({
      name: "read_file",
      description: "Read file",
      parameters: { type: "object" },
      execute: async () => ({ success: true, content: "data" }),
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        planMode: true,
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )
    await loop.run("Plan this", "session-1")

    const request = llm.requests[0]
    expect(request.tools ?? []).toHaveLength(0)
  })

  test("executes normally with approvedPlan and skips planning", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Done! I followed the plan." })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        planMode: true,
        approvedPlan: "Step 1: Do X\nStep 2: Do Y",
      }),
    )
    const result = await loop.run("Execute the plan", "session-1")

    expect(result.finishReason).toBe("complete")
    expect(result.output).toBe("Done! I followed the plan.")
    expect(result.iterations).toBe(1)
  })

  test("injects approved plan into system prompt", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Following plan." })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        planMode: true,
        approvedPlan: "Step 1: Read\nStep 2: Write",
      }),
    )
    await loop.run("Go", "session-1")

    const request = llm.requests[0]
    expect(request.systemPrompt).toContain("Step 1: Read")
    expect(request.systemPrompt).toContain("approved-plan")
  })

  test("tracks token usage during planning", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      text: "Plan here",
      usage: { inputTokens: 500, outputTokens: 200 },
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, { planMode: true }),
    )
    const result = await loop.run("Plan", "session-1")

    expect(result.totalTokens.input).toBe(500)
    expect(result.totalTokens.output).toBe(200)
  })

  test("runs normally when planMode is false", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Normal response" })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, { planMode: false }),
    )
    const result = await loop.run("Hello", "session-1")

    expect(result.finishReason).toBe("complete")
    expect(result.output).toBe("Normal response")
  })
})

describe("E2E Integration", () => {
  test("multi-step tool chain reads then analyzes then responds", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "read_file", args: { path: "/data.json" } }],
    })
    llm.addResponse({
      toolCalls: [{ id: "tc2", name: "analyze", args: { data: "raw" } }],
    })
    llm.addResponse({ text: "Analysis complete. Found 3 issues." })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read_file", '{"items": [1,2,3]}'))
    tools.register(makeTool("analyze", "3 issues found"))

    const events: LoopEvent[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
        onEvent: (e) => events.push(e),
      }),
    )

    const result = await loop.run("Analyze data.json", "s1")

    expect(result.success).toBe(true)
    expect(result.output).toBe("Analysis complete. Found 3 issues.")
    expect(result.iterations).toBe(3)
    expect(result.toolCalls).toHaveLength(2)
    expect(result.toolCalls[0].name).toBe("read_file")
    expect(result.toolCalls[1].name).toBe("analyze")

    const toolStarts = events.filter((e) => e.type === "tool:start")
    const toolEnds = events.filter((e) => e.type === "tool:end")
    expect(toolStarts).toHaveLength(2)
    expect(toolEnds).toHaveLength(2)
  })

  test("plan mode then approve then execute with tools", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Step 1: Read file\nStep 2: Process" })

    const planLoop = new AgenticLoop(
      makeLoopConfig(llm, { planMode: true }),
    )
    const planResult = await planLoop.run("Process data", "s1")

    expect(planResult.finishReason).toBe("plan_pending")
    expect(planResult.output).toContain("Step 1: Read file")
    expect(planResult.toolCalls).toHaveLength(0)

    const llm2 = new MockLLMAdapter()
    llm2.addResponse({
      toolCalls: [{ id: "tc1", name: "read", args: {} }],
    })
    llm2.addResponse({ text: "Done following the plan." })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read", "file data"))

    const execLoop = new AgenticLoop(
      makeLoopConfig(llm2, {
        planMode: true,
        approvedPlan: planResult.output,
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )
    const execResult = await execLoop.run("Process data", "s2")

    expect(execResult.finishReason).toBe("complete")
    expect(execResult.output).toBe("Done following the plan.")
    expect(execResult.toolCalls).toHaveLength(1)

    expect(llm2.requests[0].systemPrompt).toContain("approved-plan")
    expect(llm2.requests[0].systemPrompt).toContain("Step 1: Read file")
  })

  test("memory-informed response", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "I see you prefer TypeScript." })

    const memory = makeMemoryStore([
      {
        id: "m1",
        type: "user",
        name: "language-pref",
        content: "User prefers TypeScript over JavaScript",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ])

    const loop = new AgenticLoop(
      makeLoopConfig(llm, { memory }),
    )
    const result = await loop.run("What language should I use?", "s1")

    expect(result.success).toBe(true)
    expect(llm.requests[0].systemPrompt).toContain("TypeScript over JavaScript")
  })

  test("MCP tool discovery and execution", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "revit_execute_script", args: { code: "test" } }],
    })
    llm.addResponse({ text: "Script executed successfully." })

    const mcpClient = makeMCPClient(
      "revit",
      [{ name: "execute_script", inputSchema: { type: "object" } }],
      { content: [{ type: "text", text: "script output" }] },
    )

    const tools = new DefaultToolRegistry()
    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
        mcpClients: [mcpClient],
      }),
    )

    const result = await loop.run("Run a script", "s1")

    expect(result.success).toBe(true)
    expect(tools.has("revit_execute_script")).toBe(true)
    expect(result.toolCalls).toHaveLength(1)
    expect(result.toolCalls[0].name).toBe("revit_execute_script")
  })

  test("error recovery when a tool fails and the LLM adjusts", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "risky_op", args: {} }],
    })
    llm.addResponse({ text: "The operation failed. Here's an alternative approach." })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("risky_op", "Permission denied", false))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )

    const result = await loop.run("Do risky operation", "s1")

    expect(result.success).toBe(true)
    expect(result.output).toContain("alternative approach")
    expect(result.toolCalls).toHaveLength(1)
    expect(result.toolCalls[0].error).toBe("Permission denied")
  })

  test("abort mid-execution", async () => {
    const controller = new AbortController()

    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "slow", args: {} }],
    })
    llm.addResponse({ text: "should not reach" })

    const tools = new DefaultToolRegistry()
    tools.register({
      name: "slow",
      description: "Slow tool",
      parameters: { type: "object" },
      execute: async () => {
        controller.abort()
        return { success: true, content: "done" }
      },
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )

    const result = await loop.run("Run slow", "s1", { abort: controller.signal })

    expect(result.finishReason).toBe("cancelled")
    expect(result.success).toBe(false)
  })

  test("hook blocks a specific tool", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "delete_all", args: {} }],
    })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("delete_all"))

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "safety-guard",
      event: HookEvent.PreToolUse,
      handler: async (payload) => {
        if (payload.data.toolCall.name === "delete_all") {
          return { action: "block" as const, reason: "Destructive operation blocked" }
        }
        return { action: "continue" as const }
      },
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
        hooks,
      }),
    )

    const result = await loop.run("Delete everything", "s1")

    expect(result.finishReason).toBe("blocked")
    expect(result.success).toBe(false)
  })

  test("max iterations with endless tool calls", async () => {
    const llm = new MockLLMAdapter()
    for (let i = 0; i < 5; i++) {
      llm.addResponse({
        toolCalls: [{ id: `tc${i}`, name: "loop_tool", args: {} }],
      })
    }

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("loop_tool"))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        agent: makeAgent({ maxIterations: 3 }),
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )

    const result = await loop.run("Keep going", "s1")

    expect(result.finishReason).toBe("max_iterations")
    expect(result.iterations).toBe(3)
  })

  test("skill detection plus tool chain", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "create_wall", args: { height: 3 } }],
    })
    llm.addResponse({ text: "Wall created at 3m height." })

    const skills = new DefaultSkillRegistry()
    skills.register({
      name: "revit",
      description: "Revit BIM",
      triggers: [{ type: "keyword", keyword: "wall" }],
    })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("create_wall", "wall-id-123"))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        skills,
        skillDetector: new DefaultSkillDetector(),
        skillLoader: {
          loadPrompt: async () => "Use Revit API for BIM operations.",
        },
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )

    const result = await loop.run("Create a wall", "s1")

    expect(result.success).toBe(true)
    expect(result.output).toBe("Wall created at 3m height.")
    expect(llm.requests[0].systemPrompt).toContain("Revit API for BIM")
    expect(result.toolCalls).toHaveLength(1)
    expect(result.toolCalls[0].result).toBe("wall-id-123")
  })

  test("token tracking across full conversation", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      text: "",
      toolCalls: [{ id: "tc1", name: "read", args: {} }],
      usage: { inputTokens: 200, outputTokens: 50 },
    })
    llm.addResponse({
      text: "Final answer.",
      usage: { inputTokens: 400, outputTokens: 100 },
    })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("read", "data"))

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
      }),
    )

    const result = await loop.run("Analyze", "s1")

    expect(result.totalTokens.input).toBe(600)
    expect(result.totalTokens.output).toBe(150)
    expect(result.iterations).toBe(2)
  })
})

describe("proof-derived finish priority", () => {
  test("cancelled beats blocked when both apply", async () => {
    const controller = new AbortController()
    controller.abort()

    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "echo", args: {} }],
    })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("echo"))

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "blocker",
      event: HookEvent.PreToolUse,
      handler: async () => ({ action: "block" as const, reason: "nope" }),
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tools,
        executor: new DefaultToolExecutor(tools),
        hooks,
      }),
    )

    const result = await loop.run("hi", "s1", { abort: controller.signal })

    expect(result.finishReason).toBe("cancelled")
    expect(result.success).toBe(false)
  })

  test("blocked beats the iteration cap when both apply", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [{ id: "tc1", name: "echo", args: {} }],
    })

    const tools = new DefaultToolRegistry()
    tools.register(makeTool("echo"))

    const hooks = new DefaultHookManager()
    hooks.register({
      name: "blocker",
      event: HookEvent.PreToolUse,
      handler: async () => ({ action: "block" as const, reason: "nope" }),
    })

    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        agent: makeAgent({ maxIterations: 1 }),
        tools,
        executor: new DefaultToolExecutor(tools),
        hooks,
      }),
    )

    const result = await loop.run("hi", "s1")

    expect(result.finishReason).toBe("blocked")
    expect(result.iterations).toBe(1)
  })
})

describe("LoopResult messages", () => {
  test("returns the conversation messages on the result", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Hello!" })

    const loop = new AgenticLoop(makeLoopConfig(llm))
    const result = await loop.run("hi", "s1")

    expect(result.messages).toEqual([
      { role: "user", content: "hi" },
      { role: "assistant", content: [{ type: "text", text: "Hello!" }] },
    ])
  })

  test("plan result carries the user message", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "STEP-PLAN" })

    const loop = new AgenticLoop(makeLoopConfig(llm, { planMode: true }))
    const result = await loop.run("plan it", "s1")

    expect(result.messages).toEqual([{ role: "user", content: "plan it" }])
  })
})

describe("thinkPhase reasoning", () => {
  test("forwards reasoning deltas as loop events", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ reasoning: "AB", text: "hi" })

    const events: LoopEvent[] = []
    const config = makeLoopConfig(llm)
    const state = createInitialState(10)

    const result = await thinkPhase(
      config,
      (e) => events.push(e),
      "sys",
      [{ role: "user", content: "hi" }],
      state,
      "s1",
    )

    expect(result.text).toBe("hi")
    const reasoningEvents = events.filter((e) => e.type === "reasoning:delta")
    expect(reasoningEvents).toEqual([{ type: "reasoning:delta", text: "AB" }])
  })
})

describe("loop races (RR-13)", () => {
  test("abort during streaming stops consumption and cancels", async () => {
    const slowLLM = {
      requests: [] as unknown[],
      stream: async () =>
        new DefaultLLMStream(
          (async function* () {
            yield { type: "text-delta", text: "start" }
            await new Promise((r) => setTimeout(r, 120))
            yield { type: "text-delta", text: "end" }
            yield {
              type: "finish",
              reason: "stop",
              usage: { inputTokens: 1, outputTokens: 1 },
            }
          })(),
        ),
    }
    const events: LoopEvent[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(slowLLM as unknown as MockLLMAdapter, {
        onEvent: (e) => events.push(e),
      }),
    )
    const controller = new AbortController()
    const pending = loop.run("hi", "s1", { abort: controller.signal })
    setTimeout(() => controller.abort(), 10)
    const result = await pending
    expect(result.finishReason).toBe("cancelled")
    expect(result.output).not.toContain("end")
    const deltas = events
      .filter((e) => e.type === "text:delta")
      .map((e) => (e.type === "text:delta" ? e.text : ""))
    expect(deltas).toEqual(["start"])
  })

  test("PreToolUse block completes results for every call in the batch", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({
      toolCalls: [
        { id: "c1", name: "echo", args: {} },
        { id: "c2", name: "echo", args: {} },
        { id: "c3", name: "echo", args: {} },
      ],
    })
    llm.addResponse({ text: "after" })
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "blocker",
      event: HookEvent.PreToolUse,
      handler: async ({ data }) =>
        data.toolCall.id === "c2"
          ? { action: "block", reason: "nope" }
          : { action: "continue" },
    })
    const tools = new DefaultToolRegistry()
    tools.register(makeTool("echo", "echo result"))
    const loop = new AgenticLoop(
      makeLoopConfig(llm, { hooks, tools, executor: new DefaultToolExecutor(tools) }),
    )
    const result = await loop.run("go", "s1")
    expect(result.finishReason).toBe("blocked")
    const toolResults = result.messages
      .filter((m) => m.role === "tool")
      .map((m) => (m.role === "tool" ? m.toolCallId : ""))
    expect(toolResults).toEqual(["c1", "c2", "c3"])
  })

  test("throwing SessionEnd hook does not lose the result", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "done-text" })
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "end-boom",
      event: HookEvent.SessionEnd,
      handler: async () => {
        throw new Error("end-boom")
      },
    })
    const loop = new AgenticLoop(makeLoopConfig(llm, { hooks }))
    const result = await loop.run("go", "s1")
    expect(result.finishReason).toBe("complete")
    expect(result.output).toBe("done-text")
  })

  test("throwing Error hook does not lose the error result or done event", async () => {
    const failing = {
      stream: async () => {
        throw new Error("llm-down")
      },
    }
    const hooks = new DefaultHookManager()
    hooks.register({
      name: "err-boom",
      event: HookEvent.Error,
      handler: async () => {
        throw new Error("err-hook-boom")
      },
    })
    const events: LoopEvent[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(failing as unknown as MockLLMAdapter, {
        hooks,
        onEvent: (e) => events.push(e),
      }),
    )
    const result = await loop.run("go", "s1")
    expect(result.finishReason).toBe("error")
    expect(events.some((e) => e.type === "done")).toBe(true)
  })
})

describe("message aliasing (RR-14)", () => {
  test("mutating result messages does not reach caller history objects", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "new" })
    const history: Message[] = [
      { role: "assistant", content: [{ type: "text", text: "orig" }] },
    ]
    const loop = new AgenticLoop(makeLoopConfig(llm))
    const result = await loop.run("hi", "s1", { history })
    const first = result.messages[0]
    expect(first).not.toBe(history[0])
    if (first.role === "assistant") {
      ;(first.content[0] as { text: string }).text = "MUTATED"
    }
    expect(history[0]).toEqual({
      role: "assistant",
      content: [{ type: "text", text: "orig" }],
    })
  })

  test("mutating result user parts does not reach caller input array", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "ok" })
    const input = [{ type: "text" as const, text: "hello" }]
    const loop = new AgenticLoop(makeLoopConfig(llm))
    const result = await loop.run(input, "s1")
    const userMsg = result.messages.find((m) => m.role === "user")
    if (userMsg && userMsg.role === "user" && Array.isArray(userMsg.content)) {
      ;(userMsg.content[0] as { text: string }).text = "MUTATED"
    }
    expect(input[0].text).toBe("hello")
  })

  test("result messages array is independent of the caller's history array", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "ok" })
    const history: Message[] = [{ role: "user", content: "earlier" }]
    const loop = new AgenticLoop(makeLoopConfig(llm))
    const result = await loop.run("hi", "s1", { history })
    expect(result.messages).not.toBe(history)
    result.messages.pop()
    expect(history).toHaveLength(1)
  })
})

describe("loop calibration extras (RR-17)", () => {
  test("calibrate receives the system prompt char count", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "ok", usage: { inputTokens: 42, outputTokens: 1 } })
    const seen: Array<{ actual: number; systemChars?: number }> = []
    const loop = new AgenticLoop(
      makeLoopConfig(llm, {
        tokenEstimator: {
          estimate: () => 0,
          calibrate: (actual, _messages, extra) =>
            seen.push({ actual, systemChars: extra?.systemChars }),
        },
      }),
    )
    await loop.run("hi", "s1")
    expect(seen).toHaveLength(1)
    expect(seen[0].actual).toBe(42)
    expect(seen[0].systemChars).toBe(llm.requests[0].systemPrompt.length)
    expect(seen[0].systemChars).toBeGreaterThan(0)
  })
})

describe("reasoning round-trip (RR-19)", () => {
  test("reasoning reaches events but never assistant parts", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ reasoning: "SECRET-PLAN", text: "answer" })
    const types: string[] = []
    const loop = new AgenticLoop(
      makeLoopConfig(llm, { onEvent: (e) => types.push(e.type) }),
    )
    const result = await loop.run("hi", "s1")
    expect(types).toContain("reasoning:delta")
    expect(types.filter((t) => t === "reasoning")).toHaveLength(0)
    const assistant = result.messages.filter((m) => m.role === "assistant")
    expect(assistant).toHaveLength(1)
    expect(JSON.stringify(assistant)).not.toContain("SECRET-PLAN")
    expect(JSON.stringify(assistant)).toContain("answer")
  })

  test("second-turn request carries answer text, not reasoning", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ reasoning: "SECRET-PLAN", text: "answer" })
    llm.addResponse({ text: "second" })
    const loop = new AgenticLoop(makeLoopConfig(llm))
    const first = await loop.run("hi", "s1")
    await loop.run("again", "s1", { history: first.messages })
    const wire = JSON.stringify(llm.requests[1].messages)
    expect(wire).toContain("answer")
    expect(wire).not.toContain("SECRET-PLAN")
    expect(llm.requests[1].systemPrompt).not.toContain("SECRET-PLAN")
  })
})
