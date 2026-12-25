// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { PermissionsMiddleware } from "../src/caliber/tool/permissions-middleware"
import { WhitelistMiddleware } from "../src/caliber/tool/whitelist-middleware"
import { MiddlewarePipeline } from "../src/caliber/tool/pipeline"
import { DefaultToolExecutor } from "../src/caliber/tool/executor"
import { DefaultToolRegistry } from "../src/caliber/tool/registry"
import type { PermissionRule } from "../src/caliber/agent/types"
import type { Tool, ToolCall } from "../src/caliber/tool/types"
import type { Middleware, MiddlewareContext } from "../src/caliber/tool/middleware-types"

function makeTool(name: string): Tool {
  return {
    name,
    description: `Tool ${name}`,
    parameters: { type: "object" },
    execute: async () => ({ success: true, content: "ok" }),
  }
}

function ctxFor(name: string, args: Record<string, unknown> = {}): MiddlewareContext {
  const toolCall: ToolCall = { id: "c1", name, args }
  return {
    toolCall,
    tool: makeTool(name),
    toolContext: { sessionId: "s1", agentId: "a1", extensions: {} },
  }
}

async function runBefore(mw: Middleware, name: string, args: Record<string, unknown> = {}) {
  const pipeline = new MiddlewarePipeline()
  pipeline.add(mw)
  return pipeline.runBefore(ctxFor(name, args))
}

describe("PermissionsMiddleware", () => {
  test("allow rule continues", async () => {
    const rules: PermissionRule[] = [{ tool: "*", action: "*", decision: "allow" }]
    const result = await runBefore(new PermissionsMiddleware(rules), "shell", { action: "rm" })
    expect(result).toEqual({ action: "continue" })
  })

  test("deny rule blocks with exact reason", async () => {
    const rules: PermissionRule[] = [{ tool: "shell", action: "rm", decision: "deny" }]
    const result = await runBefore(new PermissionsMiddleware(rules), "shell", { action: "rm" })
    expect(result).toEqual({
      action: "block",
      reason: 'Denied by rule 0 for tool "shell" action "rm"',
    })
  })

  test("ask rule blocks structured", async () => {
    const rules: PermissionRule[] = [
      { tool: "read", action: "*", decision: "allow" },
      { tool: "shell", action: "*", decision: "ask" },
    ]
    const result = await runBefore(new PermissionsMiddleware(rules), "shell", { action: "rm" })
    expect(result).toEqual({
      action: "block",
      reason: 'Ask by rule 1 for tool "shell" action "rm"',
    })
  })

  test("default ask blocks when no rule matches", async () => {
    const rules: PermissionRule[] = [{ tool: "shell", action: "*", decision: "allow" }]
    const result = await runBefore(new PermissionsMiddleware(rules), "other", { action: "x" })
    expect(result).toEqual({
      action: "block",
      reason: 'Ask by default for tool "other" action "x"',
    })
  })

  test("first matching rule wins", async () => {
    const rules: PermissionRule[] = [
      { tool: "*", action: "*", decision: "deny" },
      { tool: "shell", action: "*", decision: "allow" },
    ]
    const result = await runBefore(new PermissionsMiddleware(rules), "shell", { action: "rm" })
    expect(result.action).toBe("block")
  })

  test("reads action from args with empty default", async () => {
    const rmRules: PermissionRule[] = [{ tool: "shell", action: "rm", decision: "allow" }]
    const rmResult = await runBefore(new PermissionsMiddleware(rmRules), "shell", { action: "rm" })
    expect(rmResult).toEqual({ action: "continue" })
    const starRules: PermissionRule[] = [{ tool: "shell", action: "*", decision: "allow" }]
    const starResult = await runBefore(new PermissionsMiddleware(starRules), "shell", {})
    expect(starResult).toEqual({ action: "continue" })
  })
})

describe("WhitelistMiddleware", () => {
  test("listed tool continues", async () => {
    const result = await runBefore(new WhitelistMiddleware(["read"]), "read")
    expect(result).toEqual({ action: "continue" })
  })

  test("unlisted tool blocks naming the tool", async () => {
    const result = await runBefore(new WhitelistMiddleware(["read"]), "rm")
    expect(result).toEqual({
      action: "block",
      reason: 'Tool "rm" is not in the allowed tools',
    })
  })

  test("undefined whitelist continues all", async () => {
    const result = await runBefore(new WhitelistMiddleware(undefined), "anything")
    expect(result).toEqual({ action: "continue" })
  })

  test("empty whitelist blocks all", async () => {
    const result = await runBefore(new WhitelistMiddleware([]), "read")
    expect(result.action).toBe("block")
  })
})

describe("enforcement end to end", () => {
  test("blocked tools never execute", async () => {
    const reg = new DefaultToolRegistry()
    let ran = false
    reg.register({
      name: "rm",
      description: "Removes",
      parameters: { type: "object" },
      execute: async () => {
        ran = true
        return { success: true, content: "deleted" }
      },
    })
    const pipeline = new MiddlewarePipeline()
    pipeline.add(new WhitelistMiddleware(["read"]))
    pipeline.add(
      new PermissionsMiddleware([{ tool: "*", action: "*", decision: "allow" }]),
    )
    const exec = new DefaultToolExecutor(reg, pipeline)
    const result = await exec.execute(
      [{ id: "c1", name: "rm", args: {} }],
      { sessionId: "s1", agentId: "a1", extensions: {} },
    )
    expect(result.blocked).toBe(true)
    expect(ran).toBe(false)
    expect(result.results.get("c1")?.success).toBe(false)
  })
})
