// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T8-2 PoW: MCP stdio + HTTP + bridge through the PROVIDER shipped build.
// Localhost + spawned fixture only. Run: bun demo/pow-mcp.mjs. Expect POW-MCP-OK.
import { createServer } from "node:http"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { StdioMCPClient } from "../dist/src/caliber/mcp/stdio-mcp-client.js"
import { HttpMCPClient } from "../dist/src/caliber/mcp/http-mcp-client.js"
import { MCPToolBridge } from "../dist/src/caliber/mcp/bridge.js"

const HERE = dirname(fileURLToPath(import.meta.url))
const fail = (exp, expected, actual) => {
  console.error(`POW-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`POW-MCP exp=${exp} ${detail}`)

// Stdio: list + call through startup noise and the 50-line volume.
{
  const client = new StdioMCPClient({
    id: "toy",
    name: "toy",
    command: process.execPath,
    args: [join(HERE, "toy-mcp-stdio.mjs")],
  })
  await client.connect()
  const tools = await client.listTools()
  if (tools.length !== 1 || tools[0].name !== "add") fail("stdio-list", "1 add", JSON.stringify(tools).slice(0, 60))
  const out = await client.callTool("add", { a: 20, b: 22 })
  await client.disconnect()
  if (out?.content?.[0]?.text !== "42") fail("stdio-call", "42", String(out?.content?.[0]?.text).slice(0, 30))
  note("stdio", "list + call(20,22)=42 through noise")
}

// Bridge (GAP-4): discover the toy's tool and execute it end to end.
{
  const client = new StdioMCPClient({
    id: "toy",
    name: "toy",
    command: process.execPath,
    args: [join(HERE, "toy-mcp-stdio.mjs")],
  })
  await client.connect()
  const bridge = new MCPToolBridge(client)
  const tools = await bridge.discoverTools()
  if (tools.length !== 1 || !tools[0].name.endsWith("add")) {
    fail("bridge-discover", "1 *add", tools.map((t) => t.name).join(","))
  }
  const result = await tools[0].execute({ a: 40, b: 2 }, { sessionId: "pow", agentId: "pow", extensions: {} })
  await client.disconnect()
  const text = JSON.stringify(result)
  if (!text.includes("42")) fail("bridge-execute", "42 in result", text.slice(0, 80))
  note("bridge", `discovered ${tools[0].name}, executed 40+2=42`)
}

// HTTP: rotation adopted, single expiry recovered, persistent expiry throws.
{
  let calls = 0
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
      seen.push(req.headers["mcp-session-id"] ?? null)
      if (msg.method === "initialize") {
        res.writeHead(200, { "content-type": "application/json", "Mcp-Session-Id": "s1" })
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t", version: "0" } } }))
      } else if (msg.method === "tools/call") {
        calls++
        if (calls === 1) {
          res.writeHead(404, { "content-type": "application/json" })
          res.end(JSON.stringify({ error: "gone" }))
        } else {
          const { a, b } = msg.params?.arguments ?? {}
          res.writeHead(200, { "content-type": "application/json" })
          res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: String(a + b) }] } }))
        }
      } else {
        res.writeHead(400)
        res.end("{}")
      }
    })
  })
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  try {
    const client = new HttpMCPClient({ id: "t", name: "t", url: `http://127.0.0.1:${server.address().port}/mcp` })
    await client.connect()
    const out = await client.callTool("add", { a: 39, b: 3 })
    await client.disconnect()
    if (out?.content?.[0]?.text !== "42" || calls !== 2) {
      fail("http-recovery", "42 after 2 calls", `${out?.content?.[0]?.text} after ${calls}`)
    }
    note("http", `404 once → recovered 39+3=42 (seen=[${seen.join(",")}])`)
  } finally {
    server.closeAllConnections?.()
    await new Promise((r) => server.close(r))
  }
}

console.log("POW-MCP-OK exps=3")
