// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore R-4: HTTP MCP session recovery. The server forgets the session
// mid-conversation: the client reconnects once, replays once, and the call
// answers. A second expiry throws — recovery is bounded, not a loop.
// Run: bun demo/explore-R4-mcp-recovery.mjs. Expect EXPLORE-R4-OK.
import { createServer } from "node:http"
import { HttpMCPClient } from "../src/caliber/mcp/http-mcp-client.ts"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-R4 exp=${exp} ${detail}`)

const serve = async (handler) => {
  const server = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk) => (body += chunk))
    req.on("end", () => handler(req, res, JSON.parse(body || "{}")))
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  return {
    url: `http://127.0.0.1:${server.address().port}/mcp`,
    close: async () => {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

const expiredOnce = async () => {
  // Server: issues s1, answers one call, forgets the session (404 once),
  // then accepts the reconnect (s2) and answers the replay.
  let session = "s1"
  let calls = 0
  const seen = []
  const srv = await serve((req, res, msg) => {
    if (msg.method === "notifications/initialized") {
      res.writeHead(202)
      res.end()
      return
    }
    if (msg.method === "initialize") {
      res.writeHead(200, { "content-type": "application/json", "Mcp-Session-Id": session })
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t", version: "0" } } }))
      return
    }
    seen.push(req.headers["mcp-session-id"] ?? null)
    if (msg.method === "tools/call") {
      calls++
      if (calls === 2) {
        res.writeHead(404, { "content-type": "application/json" })
        res.end(JSON.stringify({ error: "session gone" }))
        return
      }
      const { a, b } = msg.params?.arguments ?? {}
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: String(a + b) }] } }))
      return
    }
    if (msg.method === "tools/list") {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [] } }))
      return
    }
    res.writeHead(400)
    res.end("{}")
  })
  try {
    const client = new HttpMCPClient({ id: "t", name: "t", url: srv.url })
    await client.connect()
    const first = await client.callTool("add", { a: 1, b: 1 })
    const second = await client.callTool("add", { a: 20, b: 22 })
    await client.disconnect()
    return { first: first?.content?.[0]?.text, second: second?.content?.[0]?.text, seen }
  } finally {
    await srv.close()
  }
}

const expiredTwice = async () => {
  // Server: 404s every call after connect. Recovery must try once, then throw.
  let calls = 0
  const srv = await serve((req, res, msg) => {
    if (msg.method === "notifications/initialized") {
      res.writeHead(202)
      res.end()
      return
    }
    if (msg.method === "initialize") {
      res.writeHead(200, { "content-type": "application/json", "Mcp-Session-Id": "s9" })
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t", version: "0" } } }))
      return
    }
    if (msg.method === "tools/call") {
      calls++
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: "session gone" }))
      return
    }
    res.writeHead(400)
    res.end("{}")
  })
  try {
    const client = new HttpMCPClient({ id: "t", name: "t", url: srv.url })
    await client.connect()
    let name = null
    try {
      await client.callTool("add", { a: 1, b: 1 })
    } catch (error) {
      name = error?.constructor?.name ?? "threw"
    }
    await client.disconnect()
    return { name, calls }
  } finally {
    await srv.close()
  }
}

// E1 expired once: reconnect + replay, call answers.
{
  const out = await expiredOnce()
  if (out.first !== "2" || out.second !== "42") {
    fail("mcp-recovery", "2 then 42", `${out.first} then ${out.second}`)
  }
  note("mcp-recovery", `first=2 second=42 seen=[${out.seen.join(",")}]`)
}

// E2 expired twice: one recovery, then throws. Bounded, not a loop.
{
  const out = await expiredTwice()
  if (out.name !== "MCPRequestError" || out.calls !== 2) {
    fail("mcp-recovery-bounded", "throws after 2 calls", `${out.name} after ${out.calls}`)
  }
  note("mcp-recovery-bounded", "throws MCPRequestError after exactly 2 calls")
}

console.log("EXPLORE-R4-OK exps=2")
