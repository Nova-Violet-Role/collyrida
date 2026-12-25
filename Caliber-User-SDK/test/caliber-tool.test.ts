// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { DefaultToolExecutor } from "../src/caliber/tool/executor"
import { DefaultToolRegistry } from "../src/caliber/tool/registry"
import { MiddlewarePipeline } from "../src/caliber/tool/pipeline"
import { DuplicateRegistrationError } from "../src/caliber/errors"
import type { Tool, ToolCall, ToolContext } from "../src/caliber/tool/types"
import type { MiddlewareContext, ToolMiddlewarePipeline } from "../src/caliber/tool/middleware-types"

function makeTool(name: string, result = "ok", success = true): Tool {
  return {
    name,
    description: `Tool ${name}`,
    parameters: { type: "object" },
    execute: async () => ({ success, content: result }),
  }
}

const ctx: ToolContext = {
  sessionId: "s1",
  agentId: "a1",
  extensions: {},
}

const baseCtx: MiddlewareContext = {
  toolCall: { id: "c1", name: "test", args: { x: 1 } },
  tool: {
    name: "test",
    description: "Test tool",
    parameters: { type: "object" },
    execute: async () => ({ success: true, content: "ok" }),
  },
  toolContext: { sessionId: "s1", agentId: "a1", extensions: {} },
}

describe("DefaultToolExecutor", () => {
  test("executes a single tool call", async () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("echo", "hello"))
    const exec = new DefaultToolExecutor(reg)
    const calls: ToolCall[] = [{ id: "c1", name: "echo", args: {} }]
    const result = await exec.execute(calls, ctx)
    expect(result.results.get("c1")).toEqual({ success: true, content: "hello" })
    expect(result.blocked).toBe(false)
    expect(result.errors).toHaveLength(0)
  })

  test("executes multiple tool calls in parallel", async () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("a", "result-a"))
    reg.register(makeTool("b", "result-b"))
    const exec = new DefaultToolExecutor(reg)
    const calls: ToolCall[] = [
      { id: "c1", name: "a", args: {} },
      { id: "c2", name: "b", args: {} },
    ]
    const result = await exec.execute(calls, ctx)
    expect(result.results.get("c1")?.content).toBe("result-a")
    expect(result.results.get("c2")?.content).toBe("result-b")
    expect(result.errors).toHaveLength(0)
  })

  test("handles unknown tool gracefully", async () => {
    const reg = new DefaultToolRegistry()
    const exec = new DefaultToolExecutor(reg)
    const calls: ToolCall[] = [{ id: "c1", name: "missing", args: {} }]
    const result = await exec.execute(calls, ctx)
    expect(result.results.get("c1")?.success).toBe(false)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].toolName).toBe("missing")
  })

  test("catches tool execution errors", async () => {
    const reg = new DefaultToolRegistry()
    reg.register({
      name: "boom",
      description: "Throws",
      parameters: { type: "object" },
      execute: async () => {
        throw new Error("kaboom")
      },
    })
    const exec = new DefaultToolExecutor(reg)
    const calls: ToolCall[] = [{ id: "c1", name: "boom", args: {} }]
    const result = await exec.execute(calls, ctx)
    expect(result.results.get("c1")?.success).toBe(false)
    expect(result.results.get("c1")?.content).toBe("kaboom")
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].error).toContain('Tool "boom" failed')
  })

  test("runs middleware before with block", async () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("echo"))
    const pipeline: ToolMiddlewarePipeline = {
      runBefore: async () => ({ action: "block", reason: "nope" }),
      runAfter: async (_ctx, r) => r,
    }
    const exec = new DefaultToolExecutor(reg, pipeline)
    const result = await exec.execute([{ id: "c1", name: "echo", args: {} }], ctx)
    expect(result.blocked).toBe(true)
    expect(result.results.get("c1")?.success).toBe(false)
    expect(result.results.get("c1")?.content).toContain("Blocked")
  })

  test("runs middleware before with modified args", async () => {
    const reg = new DefaultToolRegistry()
    const receivedArgs: Record<string, unknown>[] = []
    reg.register({
      name: "echo",
      description: "Echo",
      parameters: { type: "object" },
      execute: async (args) => {
        receivedArgs.push(args)
        return { success: true, content: "ok" }
      },
    })
    const pipeline: ToolMiddlewarePipeline = {
      runBefore: async () => ({ action: "modify", args: { injected: true } }),
      runAfter: async (_ctx, r) => r,
    }
    const exec = new DefaultToolExecutor(reg, pipeline)
    await exec.execute([{ id: "c1", name: "echo", args: { original: true } }], ctx)
    expect(receivedArgs[0]).toEqual({ injected: true })
  })

  test("runs middleware after transforming result", async () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("echo", "original"))
    const pipeline: ToolMiddlewarePipeline = {
      runBefore: async () => ({ action: "continue" }),
      runAfter: async () => ({ success: true, content: "transformed" }),
    }
    const exec = new DefaultToolExecutor(reg, pipeline)
    const result = await exec.execute([{ id: "c1", name: "echo", args: {} }], ctx)
    expect(result.results.get("c1")?.content).toBe("transformed")
  })
})

describe("MiddlewarePipeline runBefore", () => {
  test("returns continue when no middlewares", async () => {
    const pipeline = new MiddlewarePipeline()
    const result = await pipeline.runBefore(baseCtx)
    expect(result.action).toBe("continue")
  })

  test("first block wins", async () => {
    const pipeline = new MiddlewarePipeline()
    const calls: string[] = []
    pipeline.add({
      name: "blocker",
      before: async () => {
        calls.push("blocker")
        return { action: "block", reason: "denied" }
      },
    })
    pipeline.add({
      name: "after",
      before: async () => {
        calls.push("after")
        return { action: "continue" }
      },
    })
    const result = await pipeline.runBefore(baseCtx)
    expect(result.action).toBe("block")
    expect(calls).toEqual(["blocker"])
  })

  test("accumulates arg modifications across middlewares", async () => {
    const pipeline = new MiddlewarePipeline()
    pipeline.add({
      name: "m1",
      before: async () => ({ action: "modify", args: { x: 1, added1: true } }),
    })
    pipeline.add({
      name: "m2",
      before: async (ctx) => ({
        action: "modify",
        args: { ...ctx.toolCall.args, added2: true },
      }),
    })
    const result = await pipeline.runBefore(baseCtx)
    expect(result.action).toBe("modify")
    if (result.action === "modify") {
      expect(result.args).toEqual({ x: 1, added1: true, added2: true })
    }
  })

  test("returns continue when all middlewares continue", async () => {
    const pipeline = new MiddlewarePipeline()
    pipeline.add({
      name: "noop",
      before: async () => ({ action: "continue" }),
    })
    const result = await pipeline.runBefore(baseCtx)
    expect(result.action).toBe("continue")
  })

  test("skips middlewares without before", async () => {
    const pipeline = new MiddlewarePipeline()
    pipeline.add({
      name: "after-only",
      after: async (_ctx) => ({ success: true, content: "ok" }),
    })
    const result = await pipeline.runBefore(baseCtx)
    expect(result.action).toBe("continue")
  })
})

describe("MiddlewarePipeline runAfter", () => {
  test("returns original result when no middlewares", async () => {
    const pipeline = new MiddlewarePipeline()
    const result = await pipeline.runAfter(baseCtx, { success: true, content: "original" })
    expect(result.content).toBe("original")
  })

  test("chains result transformations", async () => {
    const pipeline = new MiddlewarePipeline()
    pipeline.add({
      name: "m1",
      after: async (ctx) => ({ ...ctx.result, content: (ctx.result.content as string) + "+m1" }),
    })
    pipeline.add({
      name: "m2",
      after: async (ctx) => ({ ...ctx.result, content: (ctx.result.content as string) + "+m2" }),
    })
    const result = await pipeline.runAfter(baseCtx, { success: true, content: "base" })
    expect(result.content).toBe("base+m1+m2")
  })

  test("skips middlewares without after", async () => {
    const pipeline = new MiddlewarePipeline()
    pipeline.add({
      name: "before-only",
      before: async () => ({ action: "continue" }),
    })
    const result = await pipeline.runAfter(baseCtx, { success: true, content: "unchanged" })
    expect(result.content).toBe("unchanged")
  })
})

describe("MiddlewarePipeline remove", () => {
  test("removes middleware by name", async () => {
    const pipeline = new MiddlewarePipeline()
    pipeline.add({
      name: "m1",
      before: async () => ({ action: "block", reason: "blocked" }),
    })
    pipeline.remove("m1")
    const result = await pipeline.runBefore(baseCtx)
    expect(result.action).toBe("continue")
  })

  test("remove non-existent does nothing", () => {
    const pipeline = new MiddlewarePipeline()
    expect(() => pipeline.remove("nope")).not.toThrow()
  })
})

describe("DefaultToolRegistry", () => {
  test("registers and retrieves a tool", () => {
    const reg = new DefaultToolRegistry()
    const tool = makeTool("read")
    reg.register(tool)
    expect(reg.get("read")).toBe(tool)
  })

  test("returns undefined for missing tool", () => {
    const reg = new DefaultToolRegistry()
    expect(reg.get("nope")).toBeUndefined()
  })

  test("throws DuplicateRegistrationError on duplicate registration", () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("read"))
    expect(() => reg.register(makeTool("read"))).toThrow(DuplicateRegistrationError)
  })

  test("has returns correct boolean", () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("read"))
    expect(reg.has("read")).toBe(true)
    expect(reg.has("nope")).toBe(false)
  })

  test("getAll returns all registered tools", () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("a"))
    reg.register(makeTool("b"))
    reg.register(makeTool("c"))
    const all = reg.getAll()
    expect(all).toHaveLength(3)
    expect(all.map((t) => t.name)).toEqual(expect.arrayContaining(["a", "b", "c"]))
  })

  test("getDeferred returns only shouldDefer tools", () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("normal"))
    reg.register({ ...makeTool("deferred1"), shouldDefer: true, searchHint: "search hint" })
    reg.register({ ...makeTool("deferred2"), shouldDefer: true })
    const deferred = reg.getDeferred()
    expect(deferred).toHaveLength(2)
    expect(deferred.map((d) => d.name)).toEqual(expect.arrayContaining(["deferred1", "deferred2"]))
    expect(deferred.find((d) => d.name === "deferred1")?.searchHint).toBe("search hint")
  })

  test("getNonDeferred excludes deferred tools", () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("normal1"))
    reg.register(makeTool("normal2"))
    reg.register({ ...makeTool("deferred"), shouldDefer: true })
    const nonDeferred = reg.getNonDeferred()
    expect(nonDeferred).toHaveLength(2)
    expect(nonDeferred.map((t) => t.name)).toEqual(expect.arrayContaining(["normal1", "normal2"]))
  })

  test("getNonDeferred returns all when none deferred", () => {
    const reg = new DefaultToolRegistry()
    reg.register(makeTool("a"))
    reg.register(makeTool("b"))
    expect(reg.getNonDeferred()).toHaveLength(2)
    expect(reg.getDeferred()).toHaveLength(0)
  })
})

describe("executor consumer contract (RR-12)", () => {
  const ctx: ToolContext = { sessionId: "s1" }
  const call = (id: string, name: string, args: Record<string, unknown> = {}): ToolCall => ({
    id,
    name,
    args,
  })

  test("results are in call order regardless of completion order", async () => {
    const reg = new DefaultToolRegistry()
    reg.register({
      ...makeTool("slow"),
      execute: async () => {
        await new Promise((r) => setTimeout(r, 30))
        return { success: true, content: "slow-ran" }
      },
    })
    reg.register(makeTool("fast", "fast-ran"))
    const ex = new DefaultToolExecutor(reg)
    const out = await ex.execute([call("c1", "slow"), call("c2", "fast")], ctx)
    expect([...out.results.keys()]).toEqual(["c1", "c2"])
    expect(out.results.get("c1")?.content).toBe("slow-ran")
  })

  test("errors are in call order regardless of completion order", async () => {
    const reg = new DefaultToolRegistry()
    reg.register({
      ...makeTool("slowfail"),
      execute: async () => {
        await new Promise((r) => setTimeout(r, 30))
        throw new Error("slow-boom")
      },
    })
    reg.register({
      ...makeTool("fastfail"),
      execute: async () => {
        throw new Error("fast-boom")
      },
    })
    const ex = new DefaultToolExecutor(reg)
    const out = await ex.execute([call("c1", "slowfail"), call("c2", "fastfail")], ctx)
    expect(out.errors.map((e) => e.callId)).toEqual(["c1", "c2"])
  })

  test("throwing before middleware: tool never runs, error wrapped, result raw", async () => {
    let ran = false
    const reg = new DefaultToolRegistry()
    reg.register({
      ...makeTool("read"),
      execute: async () => {
        ran = true
        return { success: true, content: "x" }
      },
    })
    const pipe = new MiddlewarePipeline()
    pipe.add({
      name: "boom",
      before: async () => {
        throw new Error("mw-boom")
      },
    })
    const ex = new DefaultToolExecutor(reg, pipe)
    const out = await ex.execute([call("c1", "read")], ctx)
    expect(ran).toBe(false)
    expect(out.results.get("c1")).toEqual({ success: false, content: "mw-boom" })
    expect(out.errors).toHaveLength(1)
    expect(out.errors[0].error).toContain("mw-boom")
    expect(out.blocked).toBe(false)
  })

  test("throwing after middleware replaces the ran tool's result with an error", async () => {
    let ran = false
    const reg = new DefaultToolRegistry()
    reg.register({
      ...makeTool("read"),
      execute: async () => {
        ran = true
        return { success: true, content: "x" }
      },
    })
    const pipe = new MiddlewarePipeline()
    pipe.add({
      name: "boom-after",
      after: async () => {
        throw new Error("after-boom")
      },
    })
    const ex = new DefaultToolExecutor(reg, pipe)
    const out = await ex.execute([call("c1", "read")], ctx)
    expect(ran).toBe(true)
    expect(out.results.get("c1")).toEqual({ success: false, content: "after-boom" })
    expect(out.errors).toHaveLength(1)
  })

  test("unknown tool: error without the blocked flag", async () => {
    const reg = new DefaultToolRegistry()
    const ex = new DefaultToolExecutor(reg)
    const out = await ex.execute([call("c9", "ghost")], ctx)
    expect(out.blocked).toBe(false)
    expect(out.results.get("c9")).toEqual({
      success: false,
      content: 'Tool "ghost" not found',
    })
    expect(out.errors).toHaveLength(1)
  })
})
