// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Billing probe: what does the governor charge for one turn, and who charges
// it?
//
// The live probe found the governor charging 52 tokens for a turn the provider
// billed 604. That number was measured against a real endpoint; this probe
// measures the same question against a LOCAL server that answers with a known
// usage block, so the numbers are exact and the run costs nothing.
//
// Two seams can see a turn: the model seam (which knows the provider's bill)
// and the fetch seam (which knows the bytes on the wire). This probe reports
// what EACH scope was charged, because a rate limit is spent once and two
// buckets each holding a full bill spend it twice.
//
// Run: bun eval/caliber-eval-billing.mjs
import { createServer } from "node:http"
import { Effect } from "effect"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible"
import { resetCaliberService } from "../src/caliber/adapter/provider"

const BILLED = { prompt_tokens: 28, completion_tokens: 576, total_tokens: 604 }

const server = createServer((req, res) => {
  const chunks = []
  req.on("data", (chunk) => chunks.push(chunk))
  req.on("end", () => {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
    res.writeHead(200, { "content-type": "application/json" })
    res.end(
      JSON.stringify({
        id: "chatcmpl-billing",
        object: "chat.completion",
        created: 0,
        model: body.model,
        choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        usage: BILLED,
      }),
    )
  })
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
const baseURL = `http://127.0.0.1:${address.port}/v1`

process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
process.env.OPENCODE_CALIBER_BURST = "0"
process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"
resetCaliberService()

const { caliberService } = await import("../src/caliber/adapter/provider")
const service = caliberService()

const provider = createCaliberCompatibleProvider({
  name: "billing-probe",
  baseURL,
  apiKey: "test-key",
  tin: "bulk",
  flow: "billing-probe",
})
const model = provider.languageModel("probe-model")

const started = Date.now()
const result = await model.doGenerate({
  prompt: [{ role: "user", content: [{ type: "text", text: "Reply with exactly: PROBE-OK" }] }],
})
const elapsedMs = Date.now() - started

const scopes = await Effect.runPromise(service.scopes())
const perScope = {}
for (const scope of scopes) {
  const stats = await Effect.runPromise(service.stats(scope))
  perScope[scope] = {
    chargedTokens: stats?.chargedTokens ?? null,
    pacedCount: stats?.pacedCount ?? null,
    lastRttMs: stats?.lastRttMs ?? null,
  }
}

const verdict = {
  billed: BILLED.total_tokens,
  elapsedMs,
  sdkUsage: result.usage ?? null,
  scopes: perScope,
  totalCharged: Object.values(perScope).reduce((sum, s) => sum + (s.chargedTokens ?? 0), 0),
}

console.log(JSON.stringify(verdict, null, 2))
server.close()
