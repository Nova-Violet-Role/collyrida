// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Fixture for pow-mcp (provider-local copy of the user-side toy): a toy MCP
// server over stdio. Kept per-driver so each demo/ runs standalone. Speaks
// initialize / tools/list / tools/call for one `add` tool, and misbehaves
// exactly twice: a startup noise line plus a valid-JSON non-message, and 50
// noise lines before the first tools/call answer.
import { createInterface } from "node:readline"

console.log("[toy-mcp] starting up, this line is noise")
console.log(JSON.stringify({ hello: "valid JSON, not a message" }))

let calls = 0
const rl = createInterface({ input: process.stdin })
rl.on("line", (line) => {
  let msg = null
  try {
    msg = JSON.parse(line)
  } catch {
    return
  }
  if (msg.method === "notifications/initialized") return
  const reply = (result) => console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }))
  if (msg.method === "initialize") {
    reply({ protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "toy", version: "0.0.0" } })
  } else if (msg.method === "tools/list") {
    reply({ tools: [{ name: "add", description: "adds", inputSchema: { type: "object" } }] })
  } else if (msg.method === "tools/call") {
    calls++
    if (calls === 1) {
      for (let i = 0; i < 50; i++) console.log(`[toy-mcp] noise line ${i}`)
    }
    const { a, b } = msg.params?.arguments ?? {}
    reply({ content: [{ type: "text", text: String(a + b) }] })
  }
})
