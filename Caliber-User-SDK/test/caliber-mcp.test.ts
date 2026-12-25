// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test, afterEach } from "bun:test"
import { readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { MCPToolBridge } from "../src/caliber/mcp/bridge.js"
import { JsonRpcClient } from "../src/caliber/mcp/json-rpc.js"
import { StdioMCPClient } from "../src/caliber/mcp/stdio-mcp-client.js"
import { HttpMCPClient } from "../src/caliber/mcp/http-mcp-client.js"
import {
  MCPRequestError,
  MCPConnectionError,
  MCPTimeoutError,
} from "../src/caliber/mcp/errors.js"
import { DefaultToolRegistry } from "../src/caliber/tool/registry.js"
import { makeMCPClient } from "./helpers/factories.js"

function makeClient() {
  return makeMCPClient("revit", [
    { name: "execute_script", inputSchema: { type: "object" } },
    { name: "read_file", inputSchema: { type: "object" } },
  ])
}

describe("MCPToolBridge", () => {
  test("discovers tools with the client id prefix by default", async () => {
    const bridge = new MCPToolBridge(makeClient())

    const tools = await bridge.discoverTools()

    expect(tools.map((t) => t.name).sort()).toEqual([
      "revit_execute_script",
      "revit_read_file",
    ])
  })

  test("honors a custom tool prefix", async () => {
    const bridge = new MCPToolBridge(makeClient(), { toolPrefix: "x_" })

    const tools = await bridge.discoverTools()

    expect(tools.map((t) => t.name).sort()).toEqual([
      "x_execute_script",
      "x_read_file",
    ])
  })

  test("include filter keeps only matches", async () => {
    const bridge = new MCPToolBridge(makeClient(), {
      includeFilter: ["execute_*"],
    })

    const tools = await bridge.discoverTools()

    expect(tools.map((t) => t.name)).toEqual(["revit_execute_script"])
  })

  test("exclude filter drops matches", async () => {
    const bridge = new MCPToolBridge(makeClient(), {
      excludeFilter: ["*_file"],
    })

    const tools = await bridge.discoverTools()

    expect(tools.map((t) => t.name)).toEqual(["revit_execute_script"])
  })

  test("exclude beats include when both match", async () => {
    const bridge = new MCPToolBridge(makeClient(), {
      includeFilter: ["*"],
      excludeFilter: ["*"],
    })

    const tools = await bridge.discoverTools()

    expect(tools).toHaveLength(0)
  })

  test("registerAll skips names the registry already has", async () => {
    const bridge = new MCPToolBridge(makeClient())
    const registry = new DefaultToolRegistry()
    registry.register({
      name: "revit_execute_script",
      description: "mine",
      parameters: { type: "object" },
      execute: async () => ({ success: true, content: "mine" }),
    })

    await bridge.registerAll(registry)

    expect(registry.get("revit_execute_script")?.description).toBe("mine")
    expect(registry.has("revit_read_file")).toBe(true)
  })

  test("discovers and converts MCP tools to agent format", async () => {
    const client = makeMCPClient("server1", [
      { name: "read", description: "Read a file", inputSchema: { type: "object" } },
      { name: "write", description: "Write a file", inputSchema: { type: "object" } },
    ])

    const bridge = new MCPToolBridge(client)
    const tools = await bridge.discoverTools()

    expect(tools).toHaveLength(2)
    expect(tools[0].name).toBe("server1_read")
    expect(tools[0].description).toBe("Read a file")
    expect(tools[1].name).toBe("server1_write")
  })

  test("applies custom tool prefix", async () => {
    const client = makeMCPClient("s1", [
      { name: "read", inputSchema: { type: "object" } },
    ])

    const bridge = new MCPToolBridge(client, { toolPrefix: "revit_" })
    const tools = await bridge.discoverTools()

    expect(tools[0].name).toBe("revit_read")
  })

  test("filters tools with include plus exclude patterns", async () => {
    const client = makeMCPClient("s1", [
      { name: "read_file", inputSchema: { type: "object" } },
      { name: "write_file", inputSchema: { type: "object" } },
      { name: "delete_file", inputSchema: { type: "object" } },
    ])

    const bridge = new MCPToolBridge(client, {
      includeFilter: ["*_file"],
      excludeFilter: ["delete_*"],
    })
    const tools = await bridge.discoverTools()

    expect(tools).toHaveLength(2)
    expect(tools.map((t) => t.name)).toEqual(["s1_read_file", "s1_write_file"])
  })

  test("executes tool via MCP client and returns ToolResult", async () => {
    const client = makeMCPClient("s1", [
      { name: "echo", inputSchema: { type: "object" } },
    ], {
      content: [{ type: "text", text: "hello world" }],
    })

    const bridge = new MCPToolBridge(client)
    const tools = await bridge.discoverTools()
    const result = await tools[0].execute({ msg: "hi" }, {} as any)

    expect(result.success).toBe(true)
    expect(result.content).toBe("hello world")
  })

  test("handles MCP error responses", async () => {
    const client = makeMCPClient("s1", [
      { name: "fail", inputSchema: { type: "object" } },
    ], {
      content: [{ type: "text", text: "something went wrong" }],
      isError: true,
    })

    const bridge = new MCPToolBridge(client)
    const tools = await bridge.discoverTools()
    const result = await tools[0].execute({}, {} as any)

    expect(result.success).toBe(false)
    expect(result.content).toBe("something went wrong")
  })

  test("converts image content parts to files", async () => {
    const client = makeMCPClient("s1", [
      { name: "capture", inputSchema: { type: "object" } },
    ], {
      content: [
        { type: "text", text: "captured" },
        { type: "image", data: "base64data", mimeType: "image/png" },
      ],
    })

    const bridge = new MCPToolBridge(client)
    const tools = await bridge.discoverTools()
    const result = await tools[0].execute({}, {} as any)

    expect(result.success).toBe(true)
    expect(result.content).toBe("captured")
    expect(result.files).toHaveLength(1)
    expect(result.files![0].mimeType).toBe("image/png")
    expect(result.files![0].data).toBe("base64data")
  })

  test("registers tools into a ToolRegistry", async () => {
    const client = makeMCPClient("s1", [
      { name: "read", inputSchema: { type: "object" } },
      { name: "write", inputSchema: { type: "object" } },
    ])

    const registry = new DefaultToolRegistry()
    const bridge = new MCPToolBridge(client)
    await bridge.registerAll(registry)

    expect(registry.has("s1_read")).toBe(true)
    expect(registry.has("s1_write")).toBe(true)
    expect(registry.getAll()).toHaveLength(2)
  })

  test("skips already registered tools on repeat registerAll", async () => {
    const client = makeMCPClient("s1", [
      { name: "read", inputSchema: { type: "object" } },
    ])

    const registry = new DefaultToolRegistry()
    const bridge = new MCPToolBridge(client)
    await bridge.registerAll(registry)
    await bridge.registerAll(registry)

    expect(registry.getAll()).toHaveLength(1)
  })

  test("registerFromClients handles multiple clients", async () => {
    const client1 = makeMCPClient("revit", [
      { name: "execute_script", inputSchema: { type: "object" } },
    ])
    const client2 = makeMCPClient("rhino", [
      { name: "execute_script", inputSchema: { type: "object" } },
    ])

    const registry = new DefaultToolRegistry()
    await MCPToolBridge.registerFromClients([client1, client2], registry)

    expect(registry.has("revit_execute_script")).toBe(true)
    expect(registry.has("rhino_execute_script")).toBe(true)
    expect(registry.getAll()).toHaveLength(2)
  })

  test("handles tool with missing description", async () => {
    const client = makeMCPClient("s1", [
      { name: "no_desc", inputSchema: { type: "object" } },
    ])

    const bridge = new MCPToolBridge(client)
    const tools = await bridge.discoverTools()

    expect(tools[0].description).toBe("")
  })
})

describe("JsonRpcClient", () => {
  test("creates request with incrementing IDs", () => {
    const client = new JsonRpcClient()

    const req1 = client.createRequest("tools/list")
    const req2 = client.createRequest("tools/call", { name: "read" })

    expect(req1.jsonrpc).toBe("2.0")
    expect(req1.id).toBe(1)
    expect(req1.method).toBe("tools/list")

    expect(req2.id).toBe(2)
    expect(req2.params).toEqual({ name: "read" })
  })

  test("resolves pending request on matching response", async () => {
    const client = new JsonRpcClient()

    const promise = client.waitForResponse(1)

    client.handleMessage({
      jsonrpc: "2.0",
      id: 1,
      result: { tools: ["read", "write"] },
    })

    const result = await promise
    expect(result).toEqual({ tools: ["read", "write"] })
  })

  test("rejects pending request with MCPRequestError on error response", async () => {
    const client = new JsonRpcClient()

    const promise = client.waitForResponse(1)

    client.handleMessage({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32600, message: "Invalid Request" },
    })

    await expect(promise).rejects.toBeInstanceOf(MCPRequestError)
    await expect(promise).rejects.toMatchObject({ code: -32600 })
  })

  test("ignores messages without matching ID", () => {
    const client = new JsonRpcClient()

    client.handleMessage({ jsonrpc: "2.0", id: 999, result: "orphan" })
    client.handleMessage({ jsonrpc: "2.0", method: "notification" })
  })

  test("handles string IDs", async () => {
    const client = new JsonRpcClient()

    const promise = client.waitForResponse(1)

    client.handleMessage({
      jsonrpc: "2.0",
      id: "1",
      result: "ok",
    })

    const result = await promise
    expect(result).toBe("ok")
  })

  test("request() sends and waits for response", async () => {
    const client = new JsonRpcClient()
    const sent: unknown[] = []

    const promise = client.request("tools/list", undefined, async (msg) => {
      sent.push(msg)
      setTimeout(() => {
        client.handleMessage({
          jsonrpc: "2.0",
          id: msg.id,
          result: { tools: [] },
        })
      }, 0)
    })

    const result = await promise
    expect(result).toEqual({ tools: [] })
    expect(sent).toHaveLength(1)
  })

  test("clear() rejects all pending requests with MCPConnectionError", async () => {
    const client = new JsonRpcClient()

    const p1 = client.waitForResponse(1)
    const p2 = client.waitForResponse(2)

    client.clear()

    await expect(p1).rejects.toBeInstanceOf(MCPConnectionError)
    await expect(p2).rejects.toBeInstanceOf(MCPConnectionError)
  })
})

describe("StdioMCPClient", () => {
  test("exposes id and name from config", () => {
    const client = new StdioMCPClient({
      id: "fal",
      name: "fal.ai",
      command: "npx",
      args: ["-y", "mcp-fal"],
    })

    expect(client.id).toBe("fal")
    expect(client.name).toBe("fal.ai")
  })

  test("throws MCPConnectionError when calling listTools before connect", async () => {
    const client = new StdioMCPClient({
      id: "test",
      name: "Test",
      command: "echo",
    })

    await expect(client.listTools()).rejects.toBeInstanceOf(MCPConnectionError)
  })

  test("throws MCPConnectionError when calling callTool before connect", async () => {
    const client = new StdioMCPClient({
      id: "test",
      name: "Test",
      command: "echo",
    })

    await expect(client.callTool("read", {})).rejects.toBeInstanceOf(MCPConnectionError)
  })

  test("disconnect is safe to call without connect", async () => {
    const client = new StdioMCPClient({
      id: "test",
      name: "Test",
      command: "echo",
    })

    await expect(client.disconnect()).resolves.toBeUndefined()
  })

  test("accepts environment variables in config", () => {
    const client = new StdioMCPClient({
      id: "fal",
      name: "fal.ai",
      command: "npx",
      args: ["-y", "mcp-fal"],
      env: { FAL_KEY: "test-key" },
      cwd: "/tmp",
      timeout: 5000,
    })

    expect(client.id).toBe("fal")
  })
})

const realFetchMCP = globalThis.fetch

function stubHttp(
  handler: (body: any, init: RequestInit) => unknown,
) {
  const calls: Array<{ body: any; init: RequestInit }> = []
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(init.body as string) : undefined
    calls.push({ body, init })
    return handler(body, init)
  }) as typeof fetch
  return calls
}

function httpJsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
  }
}

function makeHttpClient() {
  return new HttpMCPClient({
    id: "remote",
    name: "Test Remote",
    url: "https://mcp.test/mcp",
    authorizationToken: "tok-1",
  })
}

describe("HttpMCPClient", () => {
  afterEach(() => {
    globalThis.fetch = realFetchMCP
  })

  test("connect pins protocol and client version, then notifies initialized", async () => {
    const calls = stubHttp((body) =>
      body.method === "initialize"
        ? httpJsonResponse(
            { jsonrpc: "2.0", id: body.id, result: { serverInfo: { name: "x" } } },
            200,
            { "Mcp-Session-Id": "sess-1" },
          )
        : httpJsonResponse({}),
    )

    const client = makeHttpClient()
    await client.connect()

    expect(calls).toHaveLength(2)
    expect(calls[0].body).toMatchObject({
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        clientInfo: { name: "Test Remote", version: "1.0.0" },
      },
    })
    expect(calls[1].body.method).toBe("notifications/initialized")
    expect(calls[1].body.id).toBeUndefined()
  })

  test("listTools sends session and authorization headers", async () => {
    const calls = stubHttp((body) => {
      if (body.method === "initialize") {
        return httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} }, 200, {
          "Mcp-Session-Id": "sess-1",
        })
      }
      if (body.method === "tools/list") {
        return httpJsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          result: { tools: [{ name: "read", inputSchema: { type: "object" } }] },
        })
      }
      return httpJsonResponse({})
    })

    const client = makeHttpClient()
    await client.connect()
    const tools = await client.listTools()

    expect(tools).toHaveLength(1)
    expect(tools[0].name).toBe("read")
    const listCall = calls.find((c) => c.body.method === "tools/list")!
    const headers = new Headers(listCall.init.headers as HeadersInit)
    expect(headers.get("Mcp-Session-Id")).toBe("sess-1")
    expect(headers.get("Authorization")).toBe("Bearer tok-1")
  })

  test("callTool sends name and arguments", async () => {
    const calls = stubHttp((body) => {
      if (body.method === "tools/call") {
        return httpJsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          result: { content: [{ type: "text", text: "ok" }] },
        })
      }
      return httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} })
    })

    const client = makeHttpClient()
    await client.connect()
    const result = await client.callTool("read", { path: "/a" })

    expect(result.content).toEqual([{ type: "text", text: "ok" }])
    const call = calls.find((c) => c.body.method === "tools/call")!
    expect(call.body.params).toEqual({ name: "read", arguments: { path: "/a" } })
  })

  test("non-OK response rejects with MCPRequestError carrying the status", async () => {
    stubHttp((body) =>
      body.method === "initialize"
        ? httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} })
        : httpJsonResponse({}, 500),
    )

    const client = makeHttpClient()
    await client.connect()
    await expect(client.listTools()).rejects.toBeInstanceOf(MCPRequestError)
    await expect(client.listTools()).rejects.toMatchObject({ code: 500 })
  })

  test("error payload rejects with MCPRequestError code and message", async () => {
    stubHttp((body) => {
      if (body.method === "tools/list") {
        return httpJsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32602, message: "Invalid params" },
        })
      }
      return httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} })
    })

    const client = makeHttpClient()
    await client.connect()
    await expect(client.listTools()).rejects.toMatchObject({
      code: -32602,
      message: "Invalid params",
    })
  })

  test("fetch failure maps to connection error, timeout to timeout error", async () => {
    stubHttp(() => {
      throw new Error("down")
    })
    await expect(makeHttpClient().connect()).rejects.toBeInstanceOf(MCPConnectionError)

    const timeoutError = new Error("t")
    timeoutError.name = "TimeoutError"
    stubHttp(() => {
      throw timeoutError
    })
    await expect(makeHttpClient().connect()).rejects.toBeInstanceOf(MCPTimeoutError)
    await expect(makeHttpClient().connect()).rejects.toMatchObject({ method: "initialize" })
  })

  test("connect rejects when initialize result is empty", async () => {
    stubHttp((body) => httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: null }))

    await expect(makeHttpClient().connect()).rejects.toBeInstanceOf(MCPConnectionError)
  })

  test("disconnect sends DELETE with the session header", async () => {
    const calls = stubHttp((body) => {
      if (body.method === "initialize") {
        return httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} }, 200, {
          "Mcp-Session-Id": "sess-9",
        })
      }
      return httpJsonResponse({})
    })

    const client = makeHttpClient()
    await client.connect()
    await client.disconnect()

    const deleteCall = calls.find((c) => c.init.method === "DELETE")
    expect(deleteCall).toBeDefined()
    const headers = new Headers(deleteCall!.init.headers as HeadersInit)
    expect(headers.get("Mcp-Session-Id")).toBe("sess-9")
  })

  test("404 with a session reconnects once and replays the call", async () => {
    // Proved in CaliberMCP (classify_gone, recover_gone_ok, attempts_le_two):
    // one reconnect, one replay, then the answer.
    let calls = 0
    const seen = stubHttp((body) => {
      if (body.method === "initialize") {
        const id = calls === 0 ? "sess-1" : "sess-2"
        return httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} }, 200, {
          "Mcp-Session-Id": id,
        })
      }
      if (body.method === "tools/call") {
        calls++
        if (calls === 1) return httpJsonResponse({ error: "gone" }, 404)
        return httpJsonResponse({
          jsonrpc: "2.0",
          id: body.id,
          result: { content: [{ type: "text", text: "replayed" }] },
        })
      }
      return httpJsonResponse({})
    })

    const client = makeHttpClient()
    await client.connect()
    const result = await client.callTool("read", { path: "/a" })

    expect(result.content).toEqual([{ type: "text", text: "replayed" }])
    expect(seen.filter((c) => c.body.method === "initialize")).toHaveLength(2)
    const replays = seen.filter((c) => c.body.method === "tools/call")
    expect(replays).toHaveLength(2)
    expect(new Headers(replays[1]!.init.headers as HeadersInit).get("Mcp-Session-Id")).toBe("sess-2")
  })

  test("persistent 404 throws after exactly one recovery, never loops", async () => {
    // attempts_le_two, behaviorally: two calls, then the error surfaces.
    let calls = 0
    stubHttp((body) => {
      if (body.method === "tools/call") {
        calls++
        return httpJsonResponse({ error: "gone" }, 404)
      }
      return httpJsonResponse({ jsonrpc: "2.0", id: body.id, result: {} }, 200, {
        "Mcp-Session-Id": "sess-1",
      })
    })

    const client = makeHttpClient()
    await client.connect()
    await expect(client.callTool("read", { path: "/a" })).rejects.toMatchObject({
      code: 404,
    })
    expect(calls).toBe(2)
  })

  test("404 on initialize does not recover: no session, plain denial", async () => {
    // classify_no_session: without a session id a 404 is denied, not gone.
    let initializes = 0
    stubHttp((body) => {
      if (body.method === "initialize") {
        initializes++
        return httpJsonResponse({ error: "nope" }, 404)
      }
      return httpJsonResponse({})
    })

    await expect(makeHttpClient().connect()).rejects.toMatchObject({ code: 404 })
    expect(initializes).toBe(1)
  })
})

describe("F-18 hardening", () => {
  test("non-numeric string id is ignored, pending stays open", async () => {
    const client = new JsonRpcClient()
    const promise = client.waitForResponse(1)

    let settled = false
    void promise.then(() => {
      settled = true
    })

    client.handleMessage({ jsonrpc: "2.0", id: "abc", result: "nope" })
    await new Promise((r) => setTimeout(r, 30))
    expect(settled).toBe(false)

    client.handleMessage({ jsonrpc: "2.0", id: 1, result: "ok" })
    await expect(promise).resolves.toBe("ok")
  })

  test("spawn error rejects connect with MCPConnectionError instead of crashing", async () => {
    const client = new StdioMCPClient({
      id: "bad",
      name: "Bad",
      command: "definitely-not-a-real-command-xyz-123",
      timeout: 4000,
    })

    await expect(client.connect()).rejects.toBeInstanceOf(MCPConnectionError)
  })

  test("stderr is drained so a chatty server still completes the handshake", async () => {
    const probeFile = join(tmpdir(), `mcp-probe-${Date.now()}.json`)
    const script = [
      'const fs = require("fs");',
      'const chunk = "x".repeat(65536);',
      "for (let i = 0; i < 40; i++) fs.writeSync(2, chunk);",
      'const rl = require("readline").createInterface({ input: process.stdin });',
      'rl.on("line", (line) => {',
      "  try {",
      "    const m = JSON.parse(line);",
      '    if (m.method === "initialize") {',
      "      fs.writeFileSync(process.env.MCP_PROBE_FILE, JSON.stringify(m.params));",
      '      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { ok: true } }) + "\\n");',
      "    }",
      "  } catch {}",
      "});",
    ].join("\n")

    const client = new StdioMCPClient({
      id: "chatty",
      name: "Chatty",
      command: "node",
      args: ["-e", script],
      env: { MCP_PROBE_FILE: probeFile },
      timeout: 10000,
    })

    await client.connect()
    const params = JSON.parse(readFileSync(probeFile, "utf8"))
    expect(params.protocolVersion).toBe("2024-11-05")
    expect(params.clientInfo).toEqual({ name: "Chatty", version: "1.0.0" })
    await client.disconnect()
  }, 15000)
})

describe("proof-derived json-rpc cores", () => {
  test("leading-zero string id resolves its numeric pending", async () => {
    const client = new JsonRpcClient()
    const promise = client.waitForResponse(2)

    client.handleMessage({ jsonrpc: "2.0", id: "002", result: "two" })

    await expect(promise).resolves.toBe("two")
  })

  test("error wins when a message carries both result and error", async () => {
    const client = new JsonRpcClient()
    const promise = client.waitForResponse(1)

    client.handleMessage({
      jsonrpc: "2.0",
      id: 1,
      result: "ok",
      error: { code: -32000, message: "boom" },
    })

    await expect(promise).rejects.toBeInstanceOf(MCPRequestError)
  })

  test("late response after clear is ignored", async () => {
    const client = new JsonRpcClient()
    const promise = client.waitForResponse(1)

    client.clear()
    client.handleMessage({ jsonrpc: "2.0", id: 1, result: "late" })

    await expect(promise).rejects.toBeInstanceOf(MCPConnectionError)
  })

  test("request ids run 1, 2, 3 across creations", () => {
    const client = new JsonRpcClient()

    expect(client.createRequest("a").id).toBe(1)
    expect(client.createRequest("b").id).toBe(2)
    expect(client.createRequest("c").id).toBe(3)
  })

  test("disconnect rejects an in-flight stdio request", async () => {
    const script = [
      'const rl = require("readline").createInterface({ input: process.stdin });',
      'rl.on("line", (line) => {',
      "  try {",
      "    const m = JSON.parse(line);",
      '    if (m.method === "initialize") {',
      '      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { ok: true } }) + "\\n");',
      "    }",
      "  } catch {}",
      "});",
    ].join("\n")

    const client = new StdioMCPClient({
      id: "slow",
      name: "Slow",
      command: "node",
      args: ["-e", script],
      timeout: 10000,
    })

    await client.connect()
    const pending = client.listTools()
    pending.catch(() => {})
    await client.disconnect()
    await new Promise((r) => setTimeout(r, 300))
    await expect(pending).rejects.toBeInstanceOf(MCPConnectionError)
  }, 15000)
})
