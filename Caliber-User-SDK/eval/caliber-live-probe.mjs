// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/**
 * Live probe: does a governed request reach a REAL provider, and does the
 * governor see it?
 *
 * The wire test proves spacing against a local server. The CLI run proves the
 * config entry loads. Neither proves the governor is in the path of a real call
 * — the request could be answered with the governor absent and nothing would
 * notice. So this probe asks the governor itself, in a fixed order:
 *
 *   1. CONTROL — one call through the raw SDK. The governor must have no scope
 *      afterwards, because nothing told it to look.
 *   2. GOVERNED — one call through the adapter. The governor must have the
 *      endpoint's scope, a measured round trip, and at least one paced send.
 *
 * The knobs are set low and burst is zero so the pace is a real wait rather than
 * a rounding artefact. The key is read from the environment and never printed.
 *
 *   CALIBER_PROBE_KEY=... bun eval/caliber-live-probe.mjs
 */
import * as compatibleModule from "@ai-sdk/openai-compatible"
import { Effect } from "effect"

const rawEntry = Object.entries(compatibleModule).find(([key]) => key.startsWith("create"))
if (!rawEntry) {
  console.error("@ai-sdk/openai-compatible exposes no export starting with `create`")
  process.exit(2)
}
const rawFactory = rawEntry[1]

const KEY = process.env.CALIBER_PROBE_KEY
if (!KEY) {
  console.error("CALIBER_PROBE_KEY is not set")
  process.exit(2)
}

const BASE_URL = process.env.CALIBER_PROBE_BASE_URL ?? "https://api.refuseless.com/v1"
const MODEL = process.env.CALIBER_PROBE_MODEL ?? "deepseek-v4.1-flash-fast"
const PROMPT = "Reply with exactly: PROBE-OK"

// Set before the first service construction: the knobs are read at build time,
// and burst 0 makes the whole request cost land in the deficit.
process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "48000"
process.env.OPENCODE_CALIBER_BURST = "0"
process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"

// The build is named and checked before anything is measured: a probe pointed
// at the frozen lane reports an engine we do not ship.
const { resolveEvalBuild, requireCurrent } = await import("./caliber-eval-build.mjs")
const build = requireCurrent(resolveEvalBuild(import.meta.dir))
const BUILD = build.build

const { createCaliberCompatibleProvider } = await import(`${BUILD}/adapter/provider-openai-compatible.js`)
const { caliberService } = await import(`${BUILD}/adapter/provider.js`)

const call = async (model, label) => {
  const started = Date.now()
  const result = await model.doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: PROMPT }] }],
  })
  const text = (result.content ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
  return { label, text, elapsedMs: Date.now() - started }
}

const report = async (caliber, scope) => {
  const scopes = await Effect.runPromise(caliber.scopes())
  const stats = await Effect.runPromise(caliber.stats(scope))
  return { scopes, stats }
}

const scope = `${new URL(BASE_URL).origin}${new URL(BASE_URL).pathname}/chat/completions`
const service = caliberService()

// 1. CONTROL
const raw = rawFactory({ name: "probe-raw", baseURL: BASE_URL, apiKey: KEY })
const control = await call(raw.languageModel(MODEL), "ungoverned")
const afterControl = await report(service, scope)

// 2. GOVERNED
const governed = createCaliberCompatibleProvider({
  name: "probe-governed",
  baseURL: BASE_URL,
  apiKey: KEY,
  tin: "bulk",
  flow: "live-probe",
})
const run = await call(governed.languageModel(MODEL), "governed")
const afterGoverned = await report(service, scope)

const verdict = {
  scope,
  model: MODEL,
  control: {
    text: control.text,
    elapsedMs: control.elapsedMs,
    governorScopes: afterControl.scopes,
    governorStats: afterControl.stats ?? null,
  },
  governed: {
    text: run.text,
    elapsedMs: run.elapsedMs,
    governorScopes: afterGoverned.scopes,
    governorStats: afterGoverned.stats ?? null,
  },
}

console.log(JSON.stringify(verdict, null, 2))

const problems = []
if (!control.text.includes("PROBE-OK")) problems.push("the control call returned no PROBE-OK")
if (afterControl.scopes.length !== 0) problems.push("the governor saw the ungoverned call")
if (!run.text.includes("PROBE-OK")) problems.push("the governed call returned no PROBE-OK")
if (!afterGoverned.scopes.includes(scope)) problems.push("the governor did not see the governed call")
if (!afterGoverned.stats || afterGoverned.stats.lastRttMs <= 0) problems.push("no round trip was observed")
if (!afterGoverned.stats || afterGoverned.stats.pacedCount < 1) problems.push("no send was paced")
if (!(run.elapsedMs > control.elapsedMs)) problems.push("the governed call was not slower than the control")

if (problems.length > 0) {
  console.error("LIVE-PROBE-FAILED")
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log("LIVE-PROBE-OK")
