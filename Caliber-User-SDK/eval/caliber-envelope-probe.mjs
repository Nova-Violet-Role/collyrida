// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// The envelope, met as a consumer meets it.
//
// The unit suite proves the Governor honours an envelope. This probe answers the
// different question: does a caller who reaches for the public factory actually
// get one? It goes through `createCaliberCompatibleProvider` — the entry point a
// provider config names — against a stub server that reports a fixed bill.
//
// Run: bun eval/caliber-envelope-probe.mjs

import { createServer } from "node:http"
import { Effect } from "effect"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible"
import { caliberService, resetCaliberService } from "../src/caliber/adapter/provider"

const BILLED = { prompt_tokens: 28, completion_tokens: 576, total_tokens: 604 }

const server = createServer((req, res) => {
  req.resume()
  req.on("end", () => {
    res.writeHead(200, { "content-type": "application/json" })
    res.end(
      JSON.stringify({
        id: "chatcmpl-envelope-probe",
        object: "chat.completion",
        created: 0,
        model: "probe-model",
        choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        usage: BILLED,
      }),
    )
  })
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
const baseURL = `http://127.0.0.1:${address.port}/v1`

const turn = async (label, envelope) => {
  resetCaliberService()
  const provider = createCaliberCompatibleProvider({ name: label, baseURL, apiKey: "probe", tin: "bulk", envelope })
  await provider.languageModel("probe-model").doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
  })
  const service = caliberService(envelope)
  const scopes = await Effect.runPromise(service.scopes())
  let charged = 0
  for (const scope of scopes) charged += (await Effect.runPromise(service.stats(scope)))?.chargedTokens ?? 0
  const rate = scopes.length > 0 ? (await Effect.runPromise(service.stats(scopes[0])))?.flowRatePerMin ?? 0 : 0
  return { label, rate, charged, scopes: scopes.length }
}

const results = []
results.push(await turn("no-envelope", undefined))
results.push(await turn("tight-budget", { budgetTokensPerMin: 15_000 }))
results.push(await turn("budget-above-fence", { budgetTokensPerMin: 9_000_000 }))

server.close()

for (const r of results) console.log(`${r.label}: rate=${r.rate} charged=${r.charged} scopes=${r.scopes}`)

const base = results[0]
const tight = results[1]
const loose = results[2]

const problems = []
if (!(tight.rate < base.rate)) problems.push(`a tight budget did not tighten (${tight.rate} vs ${base.rate})`)
if (loose.rate !== base.rate) problems.push(`an envelope above the fence changed the rate (${loose.rate} vs ${base.rate})`)
if (base.charged !== BILLED.total_tokens) problems.push(`the fence alone charged ${base.charged}, bill is ${BILLED.total_tokens}`)
if (tight.charged !== BILLED.total_tokens) problems.push(`the tight envelope charged ${tight.charged}, bill is ${BILLED.total_tokens}`)

if (problems.length > 0) {
  for (const p of problems) console.log(`ENVELOPE-PROBE-FAILED ${p}`)
  process.exit(1)
}
console.log("ENVELOPE-PROBE-OK")
