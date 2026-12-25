// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Stream shape probe: what does a streaming call report, and where is the
// provider's token count?
//
// The billing probe measured a NON-streaming call: the SDK hands back
// `usage` on the result. A streaming call hands back a stream, and the count
// arrives at the end of it — where exactly is what this probe asks, because
// the settlement has to hook the right place.
//
// Run: bun eval/caliber-eval-stream-shape.mjs
import { createServer } from "node:http"

const BILLED = { prompt_tokens: 28, completion_tokens: 576, total_tokens: 604 }

const sse = [
  `data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta: { role: "assistant" } }] })}\n\n`,
  `data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta: { content: "ok" } }] })}\n\n`,
  `data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: BILLED })}\n\n`,
  "data: [DONE]\n\n",
]

const server = createServer((req, res) => {
  const chunks = []
  req.on("data", (chunk) => chunks.push(chunk))
  req.on("end", () => {
    console.log("request body:", Buffer.concat(chunks).toString("utf8"))
    res.writeHead(200, { "content-type": "text/event-stream" })
    for (const event of sse) res.write(event)
    res.end()
  })
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
const baseURL = `http://127.0.0.1:${address.port}/v1`

const { createCaliberCompatibleProvider } = await import("../src/caliber/adapter/provider-openai-compatible")

const provider = createCaliberCompatibleProvider({
  name: "stream-shape",
  baseURL,
  apiKey: "test-key",
  tin: "bulk",
  includeUsage: true,
})
const model = provider.languageModel("probe-model")

const result = await model.doStream({
  prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
})

console.log("result keys:", Object.keys(result).sort().join(", "))
console.log("result.usage:", JSON.stringify(result.usage ?? null))

const parts = []
for await (const part of result.stream) {
  parts.push({ type: part.type, keys: Object.keys(part).sort().join(","), usage: part.usage ?? null })
}
console.log("parts:")
for (const part of parts) console.log("  " + JSON.stringify(part))
server.close()
