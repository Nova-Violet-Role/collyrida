// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// The two ledgers: what the governor charged against what the provider billed.
//
// One question, one instrument: does every governed turn report exactly the
// provider's bill — no double charge, no drift across turns? Six turns run
// through the public factory against a stub server billing a different total
// each turn; the charged delta per turn must equal that turn's bill. The
// pre-fix turn is pinned at 604 billed / 628 charged (the Nov 28 billing
// snapshot, recorded double charge), labeled as history, not re-measured.
//
// Run: bun eval/caliber-eval-ledgers.mjs
import { createServer } from "node:http"
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Effect } from "effect"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible.ts"
import { caliberService, resetCaliberService } from "../src/caliber/adapter/provider.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.EVAL_LEDGERS_JSON ?? join(HERE, "eval-ledgers.json")

const TOTALS = [604, 1200, 800, 1500, 950, 2000]
const PROMPT_TOKENS = 28

const bills = [...TOTALS]
const server = createServer((req, res) => {
  req.resume()
  req.on("end", () => {
    const total = bills.shift() ?? TOTALS[0]
    res.writeHead(200, { "content-type": "application/json" })
    res.end(
      JSON.stringify({
        id: "chatcmpl-ledgers",
        object: "chat.completion",
        created: 0,
        model: "probe-model",
        choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        usage: { prompt_tokens: PROMPT_TOKENS, completion_tokens: total - PROMPT_TOKENS, total_tokens: total },
      }),
    )
  })
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
const baseURL = `http://127.0.0.1:${address.port}/v1`

resetCaliberService()
const provider = createCaliberCompatibleProvider({ name: "ledgers", baseURL, apiKey: "probe", tin: "bulk" })
const service = caliberService(undefined)
const chargedTotal = async () => {
  const scopes = await Effect.runPromise(service.scopes())
  let charged = 0
  for (const scope of scopes) charged += (await Effect.runPromise(service.stats(scope)))?.chargedTokens ?? 0
  return charged
}

const turns = []
let prev = await chargedTotal()
for (let t = 0; t < TOTALS.length; t++) {
  await provider.languageModel("probe-model").doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
  })
  const cum = await chargedTotal()
  turns.push({ turn: t + 1, billed: TOTALS[t], charged: cum - prev, cumulativeCharged: cum })
  prev = cum
}
server.close()

// Pinned, not read: eval-billing.json has since been re-measured at 604/604
// (the fix working), so the pre-fix turn survives only here, labeled.
const historical = { billed: 604, charged: 628, source: "eval-billing.json as of Nov 28, pre-fix turn" }

const doc = { generatedAt: new Date().toISOString(), turns, historical }
await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")

const problems = turns.filter((t) => t.charged !== t.billed).map((t) => `turn ${t.turn}: charged ${t.charged}, billed ${t.billed}`)
if (problems.length > 0) {
  for (const p of problems) console.log(`EVAL-LEDGERS-FAILED ${p}`)
  process.exit(1)
}
console.log(`EVAL-LEDGERS-OK turns=${turns.length} historical=${historical.billed}/${historical.charged}`)
