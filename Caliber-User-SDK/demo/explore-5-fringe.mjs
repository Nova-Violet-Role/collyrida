// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore X-5: the fringe — ui ids, anthropic smoke, stdio MCP under noise,
// HTTP MCP sessions incl. expiry. Localhost + spawned fixture only.
// Run: bun demo/explore-5-fringe.mjs. Expect EXPLORE-5-OK.
import { createServer } from "node:http"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { generateId } from "../dist-collyrida/ui/generate-id.js"
import { AnthropicAdapter } from "../dist-collyrida/adapter/anthropic-adapter.js"
import { StdioMCPClient } from "../dist-collyrida/mcp/stdio-mcp-client.js"
import { HttpMCPClient } from "../dist-collyrida/mcp/http-mcp-client.js"

const HERE = dirname(fileURLToPath(import.meta.url))
const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-5 exp=${exp} ${detail}`)

// E1 ui ids: 100 unique strings. (The dormant verdict is static — see §5.)
{
  const ids = new Set(Array.from({ length: 100 }, () => generateId()))
  if (ids.size !== 100 || [...ids].some((id) => typeof id !== "string" || id.length === 0)) {
    fail("ui-ids", "100 unique non-empty strings", `size ${ids.size}`)
  }
  note("ui-ids", "100 unique ids")
}

// E2 anthropic smoke: constructs, exposes the adapter shape. No network.
{
  const adapter = new AnthropicAdapter({ apiKey: "dummy-never-sent" })
  if (typeof adapter.stream !== "function") fail("anthropic-shape", "stream fn", typeof adapter.stream)
  note("anthropic", "constructs, stream present, no network touched")
}

// E3+E4 stdio MCP: list through startup noise, call through 50 noise lines.
{
  const client = new StdioMCPClient({
    id: "toy",
    name: "toy",
    command: process.execPath,
    args: [join(HERE, "toy-mcp-stdio.mjs")],
  })
  await client.connect()
  const tools = await client.listTools()
  if (tools.length !== 1 || tools[0].name !== "add") {
    fail("mcp-stdio-list", "1 tool named add", JSON.stringify(tools).slice(0, 80))
  }
  const out = await client.callTool("add", { a: 20, b: 22 })
  const text = out?.content?.[0]?.text
  await client.disconnect()
  if (text !== "42") fail("mcp-stdio-call", "42", String(text).slice(0, 40))
  note("mcp-stdio", "list + call(20,22)=42 through startup + 50-line noise")
}

// E5+E6 HTTP MCP: rotation adopted, expiry throws with no auto-replay.
{
  let session = "s1"
  let expired = false
  const seen = []
  const server = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk) => (body += chunk))
    req.on("end", () => {
      const msg = JSON.parse(body || "{}")
      if (msg.method === "notifications/initialized") {
        res.writeHead(202)
        res.end()
        return
      }
      if (expired) {
        res.writeHead(404, { "content-type": "application/json" })
        res.end(JSON.stringify({ error: "session gone" }))
        return
      }
      seen.push(req.headers["mcp-session-id"] ?? null)
      if (msg.method === "initialize") {
        res.writeHead(200, { "content-type": "application/json", "Mcp-Session-Id": session })
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "toy-http", version: "0.0.0" } } }))
      } else if (msg.method === "tools/list") {
        session = "s2"
        res.writeHead(200, { "content-type": "application/json", "Mcp-Session-Id": session })
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [{ name: "add", inputSchema: { type: "object" } }] } }))
      } else if (msg.method === "tools/call") {
        const { a, b } = msg.params?.arguments ?? {}
        res.writeHead(200, { "content-type": "application/json" })
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: String(a + b) }] } }))
      } else {
        res.writeHead(400)
        res.end("{}")
      }
    })
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const url = `http://127.0.0.1:${server.address().port}/mcp`
  try {
    const client = new HttpMCPClient({ id: "toy", name: "toy", url })
    await client.connect()
    const tools = await client.listTools()
    if (tools.length !== 1) fail("mcp-http-list", "1 tool", tools.length)
    // Rotation: the list answer carried s2, so the call must too.
    await client.callTool("add", { a: 1, b: 2 })
    if (seen[seen.length - 1] !== "s2") fail("mcp-http-rotation", "call carries s2", JSON.stringify(seen))
    note("mcp-http", `list + call green, rotation adopted (seen=${seen.join(",")})`)
    // Expiry: the server forgets the session AND the handshake (this toy
    // 404s everything once expired), so recovery cannot help: the client
    // tries once, the handshake 404s, and the error surfaces. Recovery
    // itself is proved by explore-R4 (reconnect + replay when the handshake
    // answers); this toy pins the unrecoverable shape.
    expired = true
    const attempt = async () => {
      try {
        await client.callTool("add", { a: 1, b: 2 })
        return "ok"
      } catch (error) {
        return error?.constructor?.name ?? "threw"
      }
    }
    const first = await attempt()
    const second = await attempt()
    if (first !== "MCPRequestError" || second !== "MCPRequestError") {
      fail("mcp-http-expiry", "MCPRequestError twice, no replay", `${first} then ${second}`)
    }
    note("mcp-http-expiry", "404-everything → MCPRequestError twice (handshake dead: unrecoverable by design; see R-4)")
    await client.disconnect()
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
}

console.log("EXPLORE-5-OK exps=6")
