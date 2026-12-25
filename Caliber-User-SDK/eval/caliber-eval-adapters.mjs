// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Live comparison of the three adapters, on the same wire, with the same tap.
//
//   openai             @ai-sdk/openai                (the adapter we dewired from cpa-gui)
//   openai-compatible  @ai-sdk/openai-compatible     (the adapter we dewired from refuseless)
//   caliber            the Caliber adapter           (what replaced both)
//
// The tap is one function, applied to the fetch each adapter uses, so the bytes
// are measured at the same layer in all three arms. For the Caliber arm the tap
// wraps the fetch the governor was given, which means the governor's own pacing
// sits ABOVE the measurement — that is deliberate: the question is what the
// application experiences, not what the wire sees after pacing.
//
// Measured per arm:
//   ttfb / ttft        first byte, first delta of any kind
//   content / think    first answer token, and the thinking gap before it
//   gaps               inter-chunk median and p95 — the honest token speed
//   stream             chunks, reasoning chunks, content chunks, clean terminator
//   delivered          what the SDK handed the application: text and reasoning parts
//
//   CALIBER_EVAL_KEY=... bun eval/caliber-eval-adapters.mjs
import { join } from "node:path"

const KEY = process.env.CALIBER_EVAL_KEY
if (!KEY) {
  console.error("CALIBER_EVAL_KEY is not set")
  process.exit(2)
}

const BASE_URL = process.env.CALIBER_EVAL_BASE_URL ?? "http://127.0.0.1:8317/v1"
const MODEL = process.env.CALIBER_EVAL_MODEL ?? "muse-spark-1.3-contributor"
const EFFORT = process.env.CALIBER_EVAL_EFFORT ?? "max"
const MAX_TOKENS = Number(process.env.CALIBER_EVAL_MAX_TOKENS ?? 1024)
const REPEATS = Number(process.env.CALIBER_EVAL_REPEATS ?? 3)
const RATES = (process.env.CALIBER_EVAL_RATES ?? "12000,60000,240000").split(",").map(Number)
const CONCURRENCY = Number(process.env.CALIBER_EVAL_CONCURRENCY ?? 3)
const PROMPT = "Write numbered facts 1-5 about the number 7. One line each. List only."

const openaiModule = await import("@ai-sdk/openai")
const compatibleModule = await import("@ai-sdk/openai-compatible")
// The build is named and checked before anything is measured. This script used
// to bind `dist-caliber`, the lane that must never move — so it could not
// observe a fix, and a figure from it described an engine we do not ship.
// `caliber-eval-build.mjs` refuses such a build by name instead.
const { resolveEvalBuild, requireCurrent } = await import("./caliber-eval-build.mjs")
const build = requireCurrent(resolveEvalBuild(import.meta.dir))
const BUILD = build.build
const { caliberFetch, FlowQueue, observeStream } = await import(`${BUILD}/adapter/caliber-adapter.js`)
const { caliberService, resetCaliberService } = await import(`${BUILD}/adapter/provider.js`)
const { Effect } = await import("effect")

const factoryOf = (module, label) => {
  const entry = Object.entries(module).find(([name]) => name.startsWith("create"))
  if (!entry) throw new Error(`${label} exposes no export starting with "create"`)
  return entry[1]
}
const openaiFactory = factoryOf(openaiModule, "@ai-sdk/openai")
const createCompatible = factoryOf(compatibleModule, "@ai-sdk/openai-compatible")

const scope = `${new URL(BASE_URL).origin}${new URL(BASE_URL).pathname}/chat/completions`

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
const median = (values) => {
  const clean = values.filter((v) => typeof v === "number")
  if (clean.length === 0) return null
  const sorted = [...clean].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  // No rounding here. A median that rounds to an integer turns a $0.0001 median into
  // exactly zero, which reads as "no cost" when the cost was measured.
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}
const p95 = (values) => {
  const clean = values.filter((v) => typeof v === "number")
  if (clean.length === 0) return null
  const sorted = [...clean].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
}

// One streamed turn through a model object. The tap is supplied by the caller so
// every arm is measured by the same code.
const streamOnce = async (model, tap, providerKey = "openaiCompatible") => {
  const sink = { value: null }
  const started = Date.now()
  const result = await model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: PROMPT }] }],
    maxOutputTokens: MAX_TOKENS,
    // Every arm must ask for the same effort. `providerOptions` is keyed by the
    // SDK that reads it, so the compatible family ignores an `openai` key and
    // would never request reasoning — which would look like an adapter defect and
    // be a measurement one.
    providerOptions: { openai: { reasoningEffort: EFFORT }, [providerKey]: { reasoningEffort: EFFORT } },
  })

  let textParts = 0
  let reasoningParts = 0
  let textLength = 0
  const reader = result.stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    const kind = part.value?.type
    if (kind === "text-delta") {
      textParts += 1
      textLength += String(part.value.textDelta ?? part.value.delta ?? "").length
    } else if (kind === "reasoning-delta" || kind === "reasoning") {
      reasoningParts += 1
    }
  }
  const usage = await result.usage

  return {
    status: 200,
    elapsedMs: Date.now() - started,
    sample: tap ? tap() : null,
    delivered: { textParts, reasoningParts, textLength },
    usage: usage ? tokenCounts(usage) : null,
  }
}

const summarize = (runs) => {
  const ok = runs.filter((run) => run.status === 200 && run.sample)
  const samples = ok.map((run) => run.sample)
  const gaps = samples.flatMap((sample) => sample.interChunkMs)
  return {
    runs: runs.length,
    ok: ok.length,
    failures: runs.filter((run) => run.status !== 200).map((run) => run.status),
    ttfbMs: median(samples.map((s) => s.ttfbMs)),
    ttftMs: median(samples.map((s) => s.ttftMs)),
    firstContentMs: median(samples.map((s) => s.firstContentMs)),
    thinkMs: median(samples.map((s) => s.thinkMs)),
    gapMedianMs: median(gaps),
    gapP95Ms: p95(gaps),
    chunks: median(samples.map((s) => s.chunks)),
    reasoningChunks: median(samples.map((s) => s.reasoningChunks)),
    contentChunks: median(samples.map((s) => s.contentChunks)),
    cleanTerminator: samples.length > 0 && samples.every((s) => s.done),
    totalMs: median(samples.map((s) => s.totalMs)),
    deliveredTextParts: median(ok.map((run) => run.delivered.textParts)),
    deliveredReasoningParts: median(ok.map((run) => run.delivered.reasoningParts)),
    deliveredTextLength: median(ok.map((run) => run.delivered.textLength)),
    completionTokens: median(ok.map((run) => run.usage?.completionTokens)),
    reasoningTokens: median(ok.map((run) => run.usage?.reasoningTokens)),
    // The whole gap distribution, not only its median and p95: a figure that
    // draws a curve needs the points, and a summary that keeps only two numbers
    // cannot be checked against the run it came from.
    gapSamples: samples.map((s) => s.interChunkMs),
    ttfbSamples: samples.map((s) => s.ttfbMs),
  }
}

// The tap every arm shares. `onSample` fires once the body is drained.
const makeTap = (fetchImpl, sink) => {
  let last = null
  let sentBody = null
  const tapped = async (input, init) => {
    // What the adapter actually put on the wire. Without this, a missing
    // parameter in one arm looks like a defect in that adapter.
    try {
      sentBody = typeof init?.body === "string" ? JSON.parse(init.body) : null
    } catch {
      sentBody = null
    }
    // The clock starts at the send, not when the response object appears: a tap
    // that starts later reports a ttfb of zero and calls it a fast provider.
    const startedAt = Date.now()
    const response = await fetchImpl(input, init)
    return observeStream(
      response,
      (sample) => {
        last = sample
        sink.value = sample
      },
      { startedAt },
    )
  }
  return { fetch: tapped, last: () => last, sent: () => sentBody }
}

const runArm = async (label, buildModel) => {
  const runs = []
  let sent = null
  for (let i = 0; i < REPEATS; i++) {
    const sink = { value: null }
    const tap = makeTap(fetch, sink)
    const model = buildModel(tap.fetch)
    try {
      const run = await streamOnce(model, tap.last)
      sent = tap.sent()
      runs.push(run)
    } catch (error) {
      runs.push({ status: 0, error: String(error?.message ?? error), sample: null, delivered: {}, usage: null })
    }
  }
  return { ...summarize(runs), sent }
}

// --- the three arms ---------------------------------------------------------

const adapters = {}

adapters["openai"] = await runArm("openai", (tapped) => {
  const provider = openaiFactory({ apiKey: KEY, baseURL: BASE_URL, fetch: tapped })
  return provider.chat(MODEL)
})

adapters["openai-compatible"] = await runArm("openai-compatible", (tapped) => {
  const provider = createCompatible({ name: "probe", apiKey: KEY, baseURL: BASE_URL, fetch: tapped })
  return provider.languageModel(MODEL)
})

// The Caliber arm: the governor is built once per rate, and the tap sits under
// it so the measurement is of the application's experience.
const caliberArms = {}
for (const rate of RATES) {
  process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = String(rate)
  process.env.OPENCODE_CALIBER_BURST = "0"
  process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"
  resetCaliberService()
  const service = caliberService()
  const queue = new FlowQueue()
  const samples = []
  const runs = []
  for (let i = 0; i < REPEATS; i++) {
    const before = samples.length
    const { createCaliberCompatibleProvider } = await import(`${BUILD}/adapter/provider-openai-compatible.js`)
    // The tap is an option of the factory, because the factory builds the fetch
    // its traffic actually uses; a wrapper created outside is bypassed.
    const provider = createCaliberCompatibleProvider({
      name: "probe",
      apiKey: KEY,
      baseURL: BASE_URL,
      tin: "bulk",
      flow: "adapter-eval",
      onStream: (sample) => samples.push(sample),
    })
    try {
      const run = await streamOnce(provider.languageModel(MODEL), () => samples[before] ?? null)
      runs.push(run)
    } catch (error) {
      runs.push({ status: 0, error: String(error?.message ?? error), sample: null, delivered: {}, usage: null })
    }
  }
  const scopes = await Effect.runPromise(service.scopes())
  caliberArms[rate] = {
    ...summarize(runs),
    governor: scopes.includes(scope) ? await Effect.runPromise(service.stats(scope)) : null,
  }
}

// --- concurrency on the governed arm ---------------------------------------

process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
process.env.OPENCODE_CALIBER_BURST = "0"
resetCaliberService()
const concurrencyService = caliberService()
const concurrencyQueue = new FlowQueue()
const concurrencySamples = []
const concurrencyGoverned = caliberFetch(fetch, concurrencyService, concurrencyQueue, {
  onStream: (sample) => concurrencySamples.push(sample),
})
const { createCaliberCompatibleProvider: createForConcurrency } = await import(
  `${BUILD}/adapter/provider-openai-compatible.js`
)
const concurrencyProvider = createForConcurrency({
  name: "probe",
  apiKey: KEY,
  baseURL: BASE_URL,
  tin: "bulk",
  flow: "concurrent",
  onStream: (sample) => concurrencySamples.push(sample),
})
// Each call must read ITS OWN sample. Reading `samples[before]` from a closure
// captures one index for every concurrent call, so all three report the same
// object — which looks like "they left together" no matter what happened.
// A failed arm is recorded, never thrown: one dead call must not take the whole
// run with it, or a flaky endpoint costs every measurement taken beside it.
const failedRun = (error) => ({
  status: 0,
  error: String(error?.message ?? error),
  sample: null,
  delivered: {},
  usage: null,
})

const concurrent = await Promise.all(
  Array.from({ length: CONCURRENCY }, (_, slot) =>
    streamOnce(concurrencyProvider.languageModel(MODEL), () => concurrencySamples[slot] ?? null).catch(failedRun),
  ),
)
const concurrencyResult = {
  requested: CONCURRENCY,
  ok: concurrent.filter((run) => run.status === 200).length,
  ttfbMs: concurrent.map((run) => run.sample?.ttfbMs ?? null),
  distinctTtfb: new Set(concurrent.map((run) => run.sample?.ttfbMs).filter((v) => v != null)).size,
  spreadsMs: (() => {
    const values = concurrent.map((run) => run.sample?.ttfbMs).filter((v) => v != null)
    return values.length > 1 ? Math.max(...values) - Math.min(...values) : 0
  })(),
  allStreamed: concurrent.every((run) => (run.sample?.chunks ?? 0) > 1),
  chunksEach: concurrent.map((run) => run.sample?.chunks ?? 0),
}

const report = {
  generatedAt: new Date().toISOString(),
  // Which engine produced these numbers. A figure that cannot say this cannot be
  // checked against the engine it claims to describe.
  build: BUILD,
  buildCurrent: build.current,
  endpoint: BASE_URL,
  model: MODEL,
  effort: EFFORT,
  maxTokens: MAX_TOKENS,
  prompt: PROMPT,
  repeats: REPEATS,
  rates: RATES,
  adapters,
  caliberArms,
  concurrency: concurrencyResult,
}

const out = process.env.CALIBER_EVAL_OUT ?? join(import.meta.dir, "eval-adapters.json")
await Bun.write(out, JSON.stringify(report, null, 2) + "\n")

const line = (label, s) =>
  `${label.padEnd(22)} ok=${s.ok}/${s.runs} ttfb=${String(s.ttfbMs).padStart(5)} ttft=${String(s.ttftMs).padStart(5)} content=${String(s.firstContentMs).padStart(5)} think=${String(s.thinkMs).padStart(5)} gap50=${String(s.gapMedianMs).padStart(4)} gap95=${String(s.gapP95Ms).padStart(4)} chunks=${String(s.chunks).padStart(3)} rsn=${String(s.reasoningChunks).padStart(3)} txt=${String(s.contentChunks).padStart(3)} done=${s.cleanTerminator} parts=${s.deliveredTextParts}/${s.deliveredReasoningParts}`

console.log(`EVAL-ADAPTERS-OK ${out}`)
console.log(`engine under test: ${BUILD} (current=${build.current})`)
console.log(`model: ${MODEL} at effort ${EFFORT} — one model, every arm, so a difference between arms is the adapter's`)
console.log("")
for (const [name, summary] of Object.entries(adapters)) console.log(line(name, summary))
for (const [rate, summary] of Object.entries(caliberArms)) console.log(line(`caliber ${rate}`, summary))
console.log("")
console.log(`concurrency ${JSON.stringify(concurrencyResult)}`)
console.log("")
for (const [name, summary] of Object.entries(adapters)) {
  const body = summary.sent
  console.log(`${name.padEnd(22)} sent: model=${body?.model} stream=${body?.stream} max_tokens=${body?.max_tokens} reasoning_effort=${body?.reasoning_effort} keys=${body ? Object.keys(body).join(",") : "none"}`)
}