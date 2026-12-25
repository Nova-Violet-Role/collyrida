// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Integrity: does the adapter carry what the provider sent?
//
// Everything else measures timing. This measures DELIVERY — whether the bytes
// and the deltas that reached the application are the ones the provider
// produced. Counting chunks proves a stream arrived; comparing the text proves
// the same content arrived. A stream can arrive and still be degraded, and that
// is the failure an adapter is judged on.
//
// Live against the real endpoint, three adapters plus Caliber at three rates:
//   wireText          what the provider sent, read by the tap on the wire
//   deliveredText     what the application received through the SDK
//   equal             byte-for-byte equality of the two
//   wireReasoning     the thinking chain the provider sent
//   deliveredReason   the thinking chain the application received
//   reasoningLost     characters of reasoning that never arrived
//   order             the kinds in arrival order, wire against delivered
//   complete          does the answer carry all five numbered facts
//   sdkOverheadMs     from first byte to first part the application saw
//
// Then, against a LOCAL server so no real endpoint is made to fail:
//   refusal           a 429 through the governed fetch reaches the SDK intact
//   lossRecorded      the governor counts it
//   abortHoldsPipe    does an aborted request keep the slot it claimed
//
//   CALIBER_EVAL_KEY=... bun eval/caliber-eval-integrity.mjs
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
const REPEATS = Number(process.env.CALIBER_EVAL_REPEATS ?? 2)
const RATES = (process.env.CALIBER_EVAL_RATES ?? "12000,60000,240000").split(",").map(Number)
const PROMPT = "Write numbered facts 1-5 about the number 7. One line each. List only."

// Price per million tokens, from the models.dev catalogue entry for this model.
// The cost of a turn is therefore a measured quantity, not a guess.
const PRICE = { input: 0.1, output: 0.2, cacheRead: 0.002 }
const usd = (tokens, perMillion) => (tokens / 1_000_000) * perMillion

const openaiModule = await import("@ai-sdk/openai")
const compatibleModule = await import("@ai-sdk/openai-compatible")
// The build is named and checked before anything is measured: a comparison
// pointed at the frozen lane reports an engine we do not ship.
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
const compatibleFactory = factoryOf(compatibleModule, "@ai-sdk/openai-compatible")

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

// One streamed turn. Returns what the wire carried and what the application got.
const streamed = async (model, tap) => {
  const started = Date.now()
  let firstPartAt = null
  let text = ""
  let reasoning = ""
  const order = []
  const result = await model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: PROMPT }] }],
    maxOutputTokens: MAX_TOKENS,
    providerOptions: { openai: { reasoningEffort: EFFORT }, openaiCompatible: { reasoningEffort: EFFORT } },
  })
  let finishReason = null
  let finishUsage = null
  const reader = result.stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    if (firstPartAt === null) firstPartAt = Date.now() - started
    if (part.value?.type === "finish") {
      finishReason = part.value.finishReason ?? part.value.finish_reason ?? null
      // The usage lives under whichever name this SDK version uses; the cost is
      // measured from tokens, so a missing usage means a missing cost, not a
      // zero cost.
      finishUsage = part.value.usage ?? part.value.totalUsage ?? part.value.providerMetadata?.usage ?? null
    }
    const kind = part.value?.type
    if (kind === "text-delta") {
      text += String(part.value.textDelta ?? part.value.delta ?? "")
      order.push("c")
    } else if (kind === "reasoning-delta") {
      reasoning += String(part.value.delta ?? part.value.textDelta ?? "")
      order.push("r")
    } else if (kind === "reasoning") {
      reasoning += String(part.value.text ?? "")
      order.push("r")
    }
  }
  const wire = tap()
  // The SDK reports usage on the result itself; the finish part is the fallback
  // for SDK versions that only put it there.
  const reported = await result.usage
  return {
    started,
    wire: wire ?? null,
    deliveredText: text,
    deliveredReasoning: reasoning,
    deliveredOrder: order,
    firstPartAt,
    finishReason,
    // One key only. A shorthand `usage,` beside this one would win, and it
    // would win with the local null — which is how the cost came out as zero.
    usage: reported ?? finishUsage ?? wire?.usage ?? null,
  }
}

const compare = (run) => {
  const wire = run.wire
  if (!wire) return null
  const wireText = wire.text ?? ""
  const wireReasoning = wire.reasoning ?? ""
  const facts = [1, 2, 3, 4, 5]
  const counts = tokenCounts(run.usage ?? run.wire?.usage)
  const promptTokens = counts.input
  const outputTokens = counts.output
  const cacheRead = counts.cacheRead
  const complete = facts.every((n) =>
    run.deliveredText
      .split(String.fromCharCode(10))
      .some((line) => {
        const trimmed = line.trim()
        return trimmed.startsWith(n + ".") || trimmed.startsWith(n + ")")
      }),
  )
  return {
    wireTextLength: wireText.length,
    deliveredTextLength: run.deliveredText.length,
    textEqual: wireText === run.deliveredText,
    wireReasoningLength: wireReasoning.length,
    deliveredReasoningLength: run.deliveredReasoning.length,
    reasoningEqual: wireReasoning === run.deliveredReasoning,
    reasoningLostChars: Math.max(0, wireReasoning.length - run.deliveredReasoning.length),
    wireOrder: wire.order ?? [],
    deliveredOrder: run.deliveredOrder,
    orderEqual: (wire.order ?? []).join("") === run.deliveredOrder.join(""),
    reasoningBeforeContent:
      run.deliveredOrder.indexOf("r") === -1
        ? false
        : run.deliveredOrder.indexOf("c") === -1
          ? true
          : run.deliveredOrder.indexOf("r") < run.deliveredOrder.indexOf("c"),
    answerComplete: complete,
    // The SDK overhead is the time from the FIRST DELTA on the wire to the first
    // PART the application saw. Measuring it from the first byte instead charges
    // the SDK for the model''s thinking time, which is the model''s cost, not the
    // adapter''s.
    // Absolute stamps, so this subtraction is origin-independent: the caller''s clock
    // and the tap''s clock may start in different places.
    appFirstPartAt: run.firstPartAt,
    appFirstPartMs: run.firstPartAt,
    sdkOverheadMs:
      run.firstPartAt !== null && wire.ttftAt !== null ? Math.max(0, run.firstPartAt - wire.ttftAt) : null,
    finishReason: run.finishReason ?? null,
    promptTokens,
    outputTokens,
    reasoningTokens: counts.reasoning,
    cacheReadTokens: cacheRead,
    costUsd:
      usd(promptTokens, PRICE.input) + usd(outputTokens, PRICE.output) + usd(cacheRead, PRICE.cacheRead),
  }
}

const armSummary = async (label, buildModel) => {
  const runs = []
  for (let i = 0; i < REPEATS; i++) {
    let last = null
    const tapped = async (input, init) => {
      const startedAt = Date.now()
      const response = await fetch(input, init)
      return observeStream(
        response,
        (sample) => {
          last = sample
        },
        { startedAt, collect: true },
      )
    }
    try {
      const model = buildModel(tapped)
      const run = await streamed(model, () => last)
      runs.push(compare(run))
    } catch (error) {
      runs.push({ error: String(error?.message ?? error) })
    }
  }
  const ok = runs.filter((run) => run && !run.error)
  return {
    label,
    runs: runs.length,
    ok: ok.length,
    errors: runs.filter((run) => run?.error).map((run) => run.error),
    // Every run, kept: a property that appears in one run and not in the next is
    // a property of the distribution, and the distribution is the finding.
    details: ok.map((run) => ({
      textEqual: run.textEqual,
      reasoningEqual: run.reasoningEqual,
      reasoningLostChars: run.reasoningLostChars,
      wireReasoningLength: run.wireReasoningLength,
      deliveredReasoningLength: run.deliveredReasoningLength,
      wireTextLength: run.wireTextLength,
      deliveredTextLength: run.deliveredTextLength,
      orderEqual: run.orderEqual,
      finishReason: run.finishReason,
      costUsd: run.costUsd,
    })),
    // Fractions, not booleans. At a small n a single truncated run flips a boolean,
    // which is how a real property gets misreported as absent.
    textEqual: `${ok.filter((run) => run.textEqual).length}/${ok.length}`,
    reasoningEqual: `${ok.filter((run) => run.reasoningEqual).length}/${ok.length}`,
    reasoningLostChars: median(ok.map((run) => run.reasoningLostChars)),
    orderEqual: `${ok.filter((run) => run.orderEqual).length}/${ok.length}`,
    reasoningBeforeContent: `${ok.filter((run) => run.reasoningBeforeContent).length}/${ok.length}`,
    answerComplete: `${ok.filter((run) => run.answerComplete).length}/${ok.length}`,
    finishReasons: ok.map((run) => run.finishReason),
    costUsd: median(ok.map((run) => run.costUsd)),
    promptTokens: median(ok.map((run) => run.promptTokens)),
    outputTokens: median(ok.map((run) => run.outputTokens)),
    reasoningTokens: median(ok.map((run) => run.reasoningTokens)),
    sdkOverheadMs: median(ok.map((run) => run.sdkOverheadMs)),
    appFirstPartMs: median(ok.map((run) => run.appFirstPartMs)),
    wireTextLength: median(ok.map((run) => run.wireTextLength)),
    deliveredTextLength: median(ok.map((run) => run.deliveredTextLength)),
    wireReasoningLength: median(ok.map((run) => run.wireReasoningLength)),
    deliveredReasoningLength: median(ok.map((run) => run.deliveredReasoningLength)),
  }
}

const arms = {}

arms["openai"] = await armSummary("openai", (tapped) => {
  const provider = openaiFactory({ apiKey: KEY, baseURL: BASE_URL, fetch: tapped })
  return provider.chat(MODEL)
})

arms["openai-compatible"] = await armSummary("openai-compatible", (tapped) => {
  // `includeUsage` asks the provider for the billed token counts in the stream.
  // Without it the usage block never arrives, and a missing cost is not a zero
  // cost — it is an unmeasured one.
  const provider = compatibleFactory({ name: "probe", apiKey: KEY, baseURL: BASE_URL, fetch: tapped, includeUsage: true })
  return provider.languageModel(MODEL)
})

const { createCaliberCompatibleProvider } = await import(`${BUILD}/adapter/provider-openai-compatible.js`)

for (const rate of RATES) {
  process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = String(rate)
  process.env.OPENCODE_CALIBER_BURST = "0"
  process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"
  resetCaliberService()
  const samples = []
  const provider = createCaliberCompatibleProvider({
    name: "probe",
    apiKey: KEY,
    baseURL: BASE_URL,
    tin: "bulk",
    flow: "integrity",
    onStream: (sample) => samples.push(sample),
    collect: true,
  })
  const runs = []
  for (let i = 0; i < REPEATS; i++) {
    const before = samples.length
    try {
      const run = await streamed(provider.languageModel(MODEL), () => samples[before] ?? null)
      runs.push(compare(run))
    } catch (error) {
      runs.push({ error: String(error?.message ?? error) })
    }
  }
  const ok = runs.filter((run) => run && !run.error)
  arms[`caliber-${rate}`] = {
    label: `caliber-${rate}`,
    runs: runs.length,
    ok: ok.length,
    errors: runs.filter((run) => run?.error).map((run) => run.error),
    // Every run, kept: a property that appears in one run and not in the next is
    // a property of the distribution, and the distribution is the finding.
    details: ok.map((run) => ({
      textEqual: run.textEqual,
      reasoningEqual: run.reasoningEqual,
      reasoningLostChars: run.reasoningLostChars,
      wireReasoningLength: run.wireReasoningLength,
      deliveredReasoningLength: run.deliveredReasoningLength,
      wireTextLength: run.wireTextLength,
      deliveredTextLength: run.deliveredTextLength,
      orderEqual: run.orderEqual,
      finishReason: run.finishReason,
      costUsd: run.costUsd,
    })),
    // Fractions, not booleans. At a small n a single truncated run flips a boolean,
    // which is how a real property gets misreported as absent.
    textEqual: `${ok.filter((run) => run.textEqual).length}/${ok.length}`,
    reasoningEqual: `${ok.filter((run) => run.reasoningEqual).length}/${ok.length}`,
    reasoningLostChars: median(ok.map((run) => run.reasoningLostChars)),
    orderEqual: `${ok.filter((run) => run.orderEqual).length}/${ok.length}`,
    reasoningBeforeContent: `${ok.filter((run) => run.reasoningBeforeContent).length}/${ok.length}`,
    answerComplete: `${ok.filter((run) => run.answerComplete).length}/${ok.length}`,
    finishReasons: ok.map((run) => run.finishReason),
    costUsd: median(ok.map((run) => run.costUsd)),
    promptTokens: median(ok.map((run) => run.promptTokens)),
    outputTokens: median(ok.map((run) => run.outputTokens)),
    reasoningTokens: median(ok.map((run) => run.reasoningTokens)),
    sdkOverheadMs: median(ok.map((run) => run.sdkOverheadMs)),
    appFirstPartMs: median(ok.map((run) => run.appFirstPartMs)),
    wireTextLength: median(ok.map((run) => run.wireTextLength)),
    deliveredTextLength: median(ok.map((run) => run.deliveredTextLength)),
    wireReasoningLength: median(ok.map((run) => run.wireReasoningLength)),
    deliveredReasoningLength: median(ok.map((run) => run.deliveredReasoningLength)),
  }
}

// A governed arm that is NOT paced: the interactive exemption means the governor
// charges the bucket but never waits. That arm isolates what the ADAPTER costs
// from what the SHAPING costs, which no single arm can do on its own.
process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
process.env.OPENCODE_CALIBER_BURST = "0"
process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "true"
resetCaliberService()
{
  const samples = []
  const provider = createCaliberCompatibleProvider({
    name: "probe",
    apiKey: KEY,
    baseURL: BASE_URL,
    tin: "interactive",
    flow: "integrity-nopace",
    onStream: (sample) => samples.push(sample),
    collect: true,
  })
  const runs = []
  for (let i = 0; i < REPEATS; i++) {
    const before = samples.length
    try {
      const run = await streamed(provider.languageModel(MODEL), () => samples[before] ?? null)
      runs.push(compare(run))
    } catch (error) {
      runs.push({ error: String(error?.message ?? error) })
    }
  }
  const ok = runs.filter((run) => run && !run.error)
  arms["caliber-nopace"] = {
    label: "caliber-nopace",
    runs: runs.length,
    ok: ok.length,
    errors: runs.filter((run) => run?.error).map((run) => run.error),
    // Every run, kept: a property that appears in one run and not in the next is
    // a property of the distribution, and the distribution is the finding.
    details: ok.map((run) => ({
      textEqual: run.textEqual,
      reasoningEqual: run.reasoningEqual,
      reasoningLostChars: run.reasoningLostChars,
      wireReasoningLength: run.wireReasoningLength,
      deliveredReasoningLength: run.deliveredReasoningLength,
      wireTextLength: run.wireTextLength,
      deliveredTextLength: run.deliveredTextLength,
      orderEqual: run.orderEqual,
      finishReason: run.finishReason,
      costUsd: run.costUsd,
    })),
    // Fractions, not booleans. At a small n a single truncated run flips a boolean,
    // which is how a real property gets misreported as absent.
    textEqual: `${ok.filter((run) => run.textEqual).length}/${ok.length}`,
    reasoningEqual: `${ok.filter((run) => run.reasoningEqual).length}/${ok.length}`,
    reasoningLostChars: median(ok.map((run) => run.reasoningLostChars)),
    orderEqual: `${ok.filter((run) => run.orderEqual).length}/${ok.length}`,
    reasoningBeforeContent: `${ok.filter((run) => run.reasoningBeforeContent).length}/${ok.length}`,
    answerComplete: `${ok.filter((run) => run.answerComplete).length}/${ok.length}`,
    finishReasons: ok.map((run) => run.finishReason),
    costUsd: median(ok.map((run) => run.costUsd)),
    promptTokens: median(ok.map((run) => run.promptTokens)),
    outputTokens: median(ok.map((run) => run.outputTokens)),
    reasoningTokens: median(ok.map((run) => run.reasoningTokens)),
    sdkOverheadMs: median(ok.map((run) => run.sdkOverheadMs)),
    appFirstPartMs: median(ok.map((run) => run.appFirstPartMs)),
    wireTextLength: median(ok.map((run) => run.wireTextLength)),
    deliveredTextLength: median(ok.map((run) => run.deliveredTextLength)),
    wireReasoningLength: median(ok.map((run) => run.wireReasoningLength)),
    deliveredReasoningLength: median(ok.map((run) => run.deliveredReasoningLength)),
  }
}

// --- against a local server, so no real endpoint is made to fail ------------

const { createServer } = await import("node:http")

const localServer = async (handler) => {
  const server = createServer(handler)
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  const url = `http://127.0.0.1:${address.port}/v1/chat/completions`
  return { server, url }
}

const refusal = await (async () => {
  const { server, url } = await localServer((_req, res) => {
    res.writeHead(429, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: { message: "rate limit reached", code: "rate_limit_exceeded" } }))
  })
  try {
    resetCaliberService()
    process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
    process.env.OPENCODE_CALIBER_BURST = "0"
    const service = caliberService()
    const queue = new FlowQueue()
    const { createCaliberCompatibleProvider: createForRefusal } = await import(
      `${BUILD}/adapter/provider-openai-compatible.js`
    )
    const provider = createForRefusal({ name: "refusal", apiKey: "k", baseURL: url, tin: "bulk", flow: "f" })
    let status = null
    let message = null
    try {
      await provider.languageModel("m").doStream({ prompt: [] })
    } catch (error) {
      status = error?.statusCode ?? error?.responseHeaders?.get?.("x-status") ?? null
      message = String(error?.message ?? error)
    }
    const scopes = await Effect.runPromise(service.scopes())
    const stats = scopes.length > 0 ? await Effect.runPromise(service.stats(scopes[0])) : null
    return { status, message, lossCount: stats?.lossCount ?? null, scopes: scopes.length }
  } finally {
    server.close()
  }
})()

// Does an aborted request keep the slot it claimed? If it does, the next
// request waits for a departure that will never happen.
const abortHoldsPipe = await (async () => {
  const { server, url } = await localServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" })
    res.write("data: {\"choices\":[{\"delta\":{\"content\":\"x\"}}]}\n\n")
    // never ends: the request is abandoned mid-stream
  })
  try {
    resetCaliberService()
    process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "12000"
    process.env.OPENCODE_CALIBER_BURST = "0"
    process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"
    const service = caliberService()
    const { createCaliberCompatibleProvider: createForAbort } = await import(
      `${BUILD}/adapter/provider-openai-compatible.js`
    )
    const provider = createForAbort({ name: "abort", apiKey: "k", baseURL: url, tin: "bulk", flow: "f" })

    // Both requests start together. If the second started only after the first
    // had finished, the first's slot would already be in the past and a leaked
    // slot would be invisible — the probe would measure nothing.
    const controller = new AbortController()
    const firstStart = Date.now()
    // The handler is attached at creation: an aborted promise with no handler is
    // an unhandled rejection, which kills the whole probe before it can report.
    const first = provider
      .languageModel("m")
      .doStream({ prompt: [], abortSignal: controller.signal })
      .catch((error) => ({ aborted: true, error: String(error?.message ?? error) }))
    const secondStart = Date.now()
    const second = provider
      .languageModel("m")
      .doStream({ prompt: [] })
      .catch((error) => ({ aborted: true, error: String(error?.message ?? error) }))
    setTimeout(() => controller.abort(), 120)

    let secondFirstByteAt = null
    try {
      const result = await second
      if (result?.stream) {
        const reader = result.stream.getReader()
        const part = await reader.read()
        if (!part.done) secondFirstByteAt = Date.now()
        await reader.cancel()
      }
    } catch {
      // the probe is about timing, not about the second request succeeding
    }
    try {
      const result = await first
      if (result?.stream) {
        // Cancelled: the stub never ends this stream, and an uncancelled reader
        // holds the socket open, which holds the process open past the report.
        const reader = result.stream.getReader()
        await reader.read()
        await reader.cancel().catch(() => {})
      }
    } catch {
      // the abort is the point
    }

    // The baseline: what ONE request costs when it has the pipe to itself. A
    // fresh governor, so the comparison is like for like.
    resetCaliberService()
    const soloService = caliberService()
    const soloProvider = createForAbort({ name: "solo", apiKey: "k", baseURL: url, tin: "bulk", flow: "solo" })
    const soloStart = Date.now()
    let soloFirstByteAt = null
    try {
      const result = await soloProvider
        .languageModel("m")
        .doStream({ prompt: [] })
        .catch((error) => ({ aborted: true, error: String(error?.message ?? error) }))
      if (result?.stream) {
        const reader = result.stream.getReader()
        const part = await reader.read()
        if (!part.done) soloFirstByteAt = Date.now()
        await reader.cancel()
      }
    } catch {}

    const scopes = await Effect.runPromise(service.scopes())
    const stats = scopes.length > 0 ? await Effect.runPromise(service.stats(scopes[0])) : null
    return {
      concurrentSecondMs: secondFirstByteAt !== null ? secondFirstByteAt - secondStart : null,
      soloMs: soloFirstByteAt !== null ? soloFirstByteAt - soloStart : null,
      firstElapsedMs: Date.now() - firstStart,
      pacedCount: stats?.pacedCount ?? null,
      lossCount: stats?.lossCount ?? null,
    }
  } finally {
    // The stub never ends its stream: close() alone waits on the open socket
    // forever, so the idle connections go first.
    server.closeAllConnections?.()
    server.close()
  }
})()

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
  arms,
  refusal,
  abortHoldsPipe,
}

const out = process.env.CALIBER_EVAL_OUT ?? join(import.meta.dir, "eval-integrity.json")
await Bun.write(out, JSON.stringify(report, null, 2) + "\n")

console.log(`EVAL-INTEGRITY-OK ${out}`)
console.log(`engine under test: ${BUILD} (current=${build.current})`)
console.log("")
for (const [name, arm] of Object.entries(arms)) {
  console.log(
    // A fraction string is truthy, so it must never be tested as a boolean.
    `${name.padEnd(22)} ok=${arm.ok}/${arm.runs} text=${arm.textEqual} reasoning=${arm.reasoningEqual} lost=${arm.reasoningLostChars}c order=${arm.orderEqual} rsnFirst=${arm.reasoningBeforeContent} complete=${arm.answerComplete} cost=$${arm.costUsd} firstPart=${arm.appFirstPartMs}ms sdkOverhead=${arm.sdkOverheadMs}ms`,
  )
  for (const error of arm.errors) console.log(`   error: ${error}`)
}
console.log("")
console.log(`refusal: status=${refusal.status} lossCount=${refusal.lossCount} scopes=${refusal.scopes}`)
console.log(`  message: ${refusal.message}`)
console.log(`abort: concurrent second=${abortHoldsPipe.concurrentSecondMs}ms  solo baseline=${abortHoldsPipe.soloMs}ms  pacedCount=${abortHoldsPipe.pacedCount}`)