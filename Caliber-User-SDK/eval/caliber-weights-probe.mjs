// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// The declared weights, met as a consumer meets them.
//
// The unit suite proves `fairShare` honours declared weights and guards the zero
// total. This probe answers the different question: does a caller who reaches
// for the public factory actually get them, and does a pathological declaration
// — every class weighted zero — stay finite all the way to the ledger?
//
// Lean answers `0 / 0` with `0` by definition. JavaScript answers `NaN`. That
// difference is the whole reason this probe exists: `CaliberWeights.zero_total_no_share`
// is free in Lean and is NOT free here unless the guard was ported.
//
// A weight only means anything with more than one flow: a lone flow takes the
// whole pool whatever its weight, which is the partition law. So each arm runs
// two flows — a bulk one and a probe one — and measures the bulk flow's wait.
//
// Run: bun eval/caliber-weights-probe.mjs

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
        id: "chatcmpl-weights-probe",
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

/** Two flows on one scope, then the bulk flow's wait for a large send. */
const measure = async (label, envelope) => {
  resetCaliberService()
  const provider = createCaliberCompatibleProvider({ name: label, baseURL, apiKey: "probe", tin: "bulk", envelope })
  await provider.languageModel("probe-model").doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
  })
  const service = caliberService(envelope)
  const scopes = await Effect.runPromise(service.scopes())
  let charged = 0
  for (const scope of scopes) charged += (await Effect.runPromise(service.stats(scope)))?.chargedTokens ?? 0

  // A probe-class flow joins the scope, so the two classes now compete and the
  // weight decides the split. Then the bulk flow asks for a large send.
  await Effect.runPromise(service.paceDelayMs("weights-probe", "probe", 0, "probe-flow"))
  const delay = await Effect.runPromise(service.paceDelayMs("weights-probe", "bulk", 19_000, "bulk-flow"))
  return { label, charged, delay }
}

const results = []
results.push(await measure("default-weights", undefined))
results.push(await measure("bulk-weighted-up", { weights: { interactive: 100, bulk: 300, probe: 12 } }))
results.push(await measure("all-weights-zero", { weights: { interactive: 0, bulk: 0, probe: 0 } }))
results.push(await measure("negative-weight", { weights: { interactive: 100, bulk: -50, probe: 12 } }))

server.close()

for (const r of results) {
  console.log(`${r.label}: bulk-wait=${r.delay}ms charged=${r.charged} finite=${Number.isFinite(r.delay)}`)
}

const [base, up, zero, negative] = results
const problems = []
for (const r of results) {
  if (!Number.isFinite(r.delay)) problems.push(`${r.label} produced a non-finite wait`)
  if (r.charged !== BILLED.total_tokens) problems.push(`${r.label} charged ${r.charged}, bill is ${BILLED.total_tokens}`)
}
if (!(up.delay < base.delay)) {
  problems.push(`weighting bulk up did not shorten its wait (${up.delay} vs ${base.delay})`)
}
if (!(zero.delay >= base.delay)) {
  problems.push(`an all-zero weight did not lengthen the wait (${zero.delay} vs ${base.delay})`)
}
if (!(negative.delay >= base.delay)) {
  problems.push(`a negative weight clamped to zero did not slow the flow (${negative.delay} vs ${base.delay})`)
}

if (problems.length > 0) {
  for (const p of problems) console.log(`WEIGHTS-PROBE-FAILED ${p}`)
  process.exit(1)
}
console.log("WEIGHTS-PROBE-OK")
