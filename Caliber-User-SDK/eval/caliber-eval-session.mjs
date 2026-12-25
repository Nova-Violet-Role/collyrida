// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Session: the run [3.4] asks for — a whole billed session per arm, growing
// context, with and without shepherding. Five turns through the raw compatible
// path and five through the governed path, same script, same model, history
// carried forward every turn. Record per turn: prompt/output/reasoning/cache
// tokens from the provider's own usage, cost from the models.dev catalogue,
// wall time, fetch attempts (attempts beyond one are retries, 429s are
// refusals). Totals per arm: bill, turns, refusals, retries, cache split.
//
// Usage:
//   CALIBER_EVAL_KEY=... bun eval/caliber-eval-session.mjs
import { join } from "node:path"
import { writeFile } from "node:fs/promises"

const KEY = process.env.CALIBER_EVAL_KEY
if (!KEY) {
  console.error("CALIBER_EVAL_KEY is not set")
  process.exit(2)
}

const OUT = process.env.EVAL_SESSION_JSON ?? join(import.meta.dir, "eval-session.json")
const BASE_URL = process.env.CALIBER_EVAL_BASE_URL ?? "http://127.0.0.1:8317/v1"
const MODEL = process.env.CALIBER_EVAL_MODEL ?? "muse-spark-1.3-contributor"
const EFFORT = process.env.CALIBER_EVAL_EFFORT ?? "max"
const MAX_TOKENS = Number(process.env.CALIBER_EVAL_MAX_TOKENS ?? 512)

// The build is named and checked before anything is measured: a comparison
// pointed at the frozen lane reports an engine we do not ship.
const { resolveEvalBuild, requireCurrent } = await import("./caliber-eval-build.mjs")
const build = requireCurrent(resolveEvalBuild(import.meta.dir))
const BUILD = build.build

// Price per million tokens, from the models.dev catalogue entry for this model.
const PRICE = { input: 0.1, output: 0.2, cacheRead: 0.002 }
const usd = (tokens, perMillion) => (tokens / 1_000_000) * perMillion

const tokenCounts = (usage) => {
  if (!usage) return { input: 0, output: 0, reasoning: 0, cacheRead: 0 }
  const input = typeof usage.inputTokens === "number" ? usage.inputTokens : (usage.inputTokens?.total ?? 0)
  const output = typeof usage.outputTokens === "number" ? usage.outputTokens : (usage.outputTokens?.total ?? 0)
  const reasoning =
    usage.outputTokens && typeof usage.outputTokens === "object"
      ? (usage.outputTokens.reasoning ?? 0)
      : (usage.reasoningTokens ?? 0)
  const cacheRead =
    usage.inputTokens && typeof usage.inputTokens === "object"
      ? (usage.inputTokens.cacheRead ?? 0)
      : (usage.cachedInputTokens ?? 0)
  return { input, output, reasoning, cacheRead }
}

// Five turns, each one requiring the earlier ones: the context grows because
// the script demands it, not because history is replayed for padding.
const TURNS = [
  "Write numbered facts 1-5 about the number 7. One line each. List only.",
  "Now add facts 6-10 about the number 7, keeping the earlier five in mind. Number every line.",
  "Summarize all ten facts in one paragraph.",
  "Translate that paragraph to French, exactly.",
  "Quote facts 3, 7 and 9 back verbatim, then add fact 11 in the same style.",
]

const compatibleModule = await import("@ai-sdk/openai-compatible")
const compatibleFactory = Object.entries(compatibleModule).find(([name]) => name.startsWith("create"))[1]
const { createCaliberCompatibleProvider } = await import(`${BUILD}/adapter/provider-openai-compatible.js`)
const { resetCaliberService } = await import(`${BUILD}/adapter/provider.js`)

const oneTurn = async (model, messages, tap) => {
  const started = Date.now()
  const result = await model.doStream({
    prompt: messages,
    maxOutputTokens: MAX_TOKENS,
    providerOptions: { openaiCompatible: { reasoningEffort: EFFORT } },
  })
  let text = ""
  let finishUsage = null
  const reader = result.stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    if (part.value?.type === "finish") {
      finishUsage = part.value.usage ?? part.value.totalUsage ?? part.value.providerMetadata?.usage ?? null
    } else if (part.value?.type === "text-delta") {
      text += String(part.value.textDelta ?? part.value.delta ?? "")
    } else if (part.value?.type === "text") {
      text += String(part.value.text ?? "")
    }
  }
  await reader.cancel().catch(() => {})
  const reported = await result.usage
  return { text, wallMs: Date.now() - started, usage: reported ?? finishUsage ?? null, attempts: tap.attempts, refusals: tap.refusals }
}

const runSession = async (label, makeModel) => {
  const tap = { attempts: 0, refusals: 0 }
  const tapped = async (input, init) => {
    tap.attempts += 1
    const response = await fetch(input, init)
    if (response.status === 429) tap.refusals += 1
    return response
  }
  const model = makeModel(tapped)
  const messages = []
  const turns = []
  for (let i = 0; i < TURNS.length; i++) {
    messages.push({ role: "user", content: [{ type: "text", text: TURNS[i] }] })
    const before = { attempts: tap.attempts, refusals: tap.refusals }
    const run = await oneTurn(model.languageModel(MODEL), messages, tap)
    messages.push({ role: "assistant", content: [{ type: "text", text: run.text }] })
    const counts = tokenCounts(run.usage)
    turns.push({
      turn: i + 1,
      promptTokens: counts.input,
      outputTokens: counts.output,
      reasoningTokens: counts.reasoning,
      cacheReadTokens: counts.cacheRead,
      costUsd: usd(counts.input, PRICE.input) + usd(counts.output, PRICE.output) + usd(counts.cacheRead, PRICE.cacheRead),
      wallMs: run.wallMs,
      attempts: tap.attempts - before.attempts,
      refusals: tap.refusals - before.refusals,
      answerChars: run.text.length,
    })
    console.log(
      `${label} t${i + 1}: in=${counts.input} out=${counts.output} rsn=${counts.reasoning} cache=${counts.cacheRead} wall=${run.wallMs}ms attempts=${tap.attempts - before.attempts}`,
    )
  }
  const sum = (key) => turns.reduce((acc, t) => acc + t[key], 0)
  return {
    turns,
    totals: {
      turns: turns.length,
      promptTokens: sum("promptTokens"),
      outputTokens: sum("outputTokens"),
      reasoningTokens: sum("reasoningTokens"),
      cacheReadTokens: sum("cacheReadTokens"),
      costUsd: turns.reduce((acc, t) => acc + t.costUsd, 0),
      wallMs: sum("wallMs"),
      attempts: sum("attempts"),
      refusals: sum("refusals"),
    },
  }
}

process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
process.env.OPENCODE_CALIBER_BURST = "0"
process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"

const raw = await runSession("raw      ", (fetchFn) =>
  compatibleFactory({ name: "session", apiKey: KEY, baseURL: BASE_URL, fetch: fetchFn, includeUsage: true }),
)
resetCaliberService()
const caliber = await runSession("caliber  ", (fetchFn) =>
  createCaliberCompatibleProvider({
    name: "session",
    apiKey: KEY,
    baseURL: BASE_URL,
    fetch: fetchFn,
    includeUsage: true,
    tin: "bulk",
    flow: "session",
    collect: true,
  }),
)

const report = {
  generatedAt: new Date().toISOString(),
  build: BUILD,
  buildCurrent: build.current,
  endpoint: BASE_URL,
  model: MODEL,
  effort: EFFORT,
  maxTokens: MAX_TOKENS,
  turnsPerArm: TURNS.length,
  script: TURNS,
  arms: { raw, caliber },
}
await writeFile(OUT, JSON.stringify(report, null, 2) + "\n")
console.log(`EVAL-SESSION-OK ${OUT}`)
console.log(`engine under test: ${BUILD} (current=${build.current})`)
for (const [name, arm] of Object.entries(report.arms)) {
  const t = arm.totals
  console.log(
    `${name}: turns=${t.turns} bill=$${t.costUsd} out=${t.outputTokens} rsn=${t.reasoningTokens} cache=${t.cacheReadTokens} refusals=${t.refusals} retries=${t.attempts - t.turns} wall=${t.wallMs}ms`,
  )
}
