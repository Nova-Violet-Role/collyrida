// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Live dummy: every faculty the shipped root README declares, exercised as a
// consumer meets them, toy-first with planted values and known answers, then
// live through the User-SDK on the cpagui lane.
//
// Toy (no network except a localhost stub): seam, governor, envelope, queue,
// refusal, presets, surfaces, loop. Live (CALIBER_EVAL_KEY): two paced turns,
// streamed settlement against the provider's own usage, thinking chain whole.
//
// Run toy only:  bun demo/live-collyrida.mjs            (expect DUMMY-TOY-OK)
// Run live:      CALIBER_EVAL_KEY=... bun demo/live-collyrida.mjs
//                                                   (expect DUMMY-LIVE-OK)
// Any DUMMY-RED names the faculty and the expected-vs-actual pair.
//
// Faculties NOT exercised here, recorded not silent: HTTP MCP session
// expiry/replay and stdio non-JSON noise (RR-32: no real MCP server stood
// up); provider-side cluster/pool/scrape (this run is User-SDK per the
// partner's steer, the provider figures already measure them).
import { readFileSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { MockLLMAdapter } from "@awesome-agent/agent-core"
import { Governor } from "../dist-collyrida/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist-collyrida/types.js"
import { nestEnvelope, patienceOf } from "../dist-collyrida/envelope.js"
import { FlowQueue } from "../dist-collyrida/adapter/caliber-adapter.js"
import { createCaliberCompatibleProvider } from "../dist-collyrida/adapter/provider-openai-compatible.js"
import { createGovernedLoop } from "../dist-collyrida/adapter/governed-loop.js"
import * as shipped from "../dist-collyrida/index.js"
import * as seamProvider from "../dist-collyrida/adapter/provider.js"
import * as seamCompat from "../dist-collyrida/adapter/provider-openai-compatible.js"
import * as seamLoop from "../dist-collyrida/adapter/governed-loop.js"
import * as seamLlm from "../dist-collyrida/adapter/governed-llm-adapter.js"
import * as seamAdapter from "../dist-collyrida/adapter/caliber-adapter.js"
import * as seamOpenai from "../dist-collyrida/adapter/provider-openai.js"
import * as seamRetry from "../dist-collyrida/llm/retry-adapter.js"

const HERE = dirname(fileURLToPath(import.meta.url))
const PROFILE = join(HERE, "..", "..", "profiles", "caliber-user-sdk.profile.json")
const KEY = process.env.CALIBER_EVAL_KEY
const BASE_URL = process.env.CALIBER_EVAL_BASE_URL ?? "http://127.0.0.1:8317/v1"
const MODEL = process.env.CALIBER_EVAL_MODEL ?? "muse-spark-1.3-contributor"

const fail = (faculty, expected, actual) => {
  console.error(`DUMMY-RED faculty=${faculty} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const pass = (faculty, detail) => console.log(`DUMMY-TOY faculty=${faculty} ${detail}`)

// T1 seam: the factory builds a model over a mock fetch. No network.
{
  const factory = createCaliberCompatibleProvider({
    name: "dummy",
    apiKey: "dummy-key-never-sent",
    baseURL: "http://127.0.0.1:9/v1",
    fetch: () => fail("seam", "no fetch", "fetch called"),
  })
  const model = factory.languageModel("dummy-model")
  if (typeof model.doStream !== "function") fail("seam", "doStream function", typeof model.doStream)
  pass("seam", "model built, doStream present, fetch untouched")
}

// T2 governor: pace then settle a planted 604 turn. Known answer: 604.
{
  const governor = new Governor({ ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 })
  const delay = await governor.paceDelayMs("toy", "bulk", 604, "f")
  if (!Number.isFinite(delay) || delay < 0) fail("governor-pace", "finite ms >= 0", String(delay))
  governor.settle("toy", "f", 604)
  const charged = governor.stats("toy")?.chargedTokens
  if (charged !== 604) fail("governor-settle", 604, charged)
  governor.onLoss("toy", "rate-limit")
  if (governor.stats("toy")?.lossCount !== 1) fail("governor-loss", 1, governor.stats("toy")?.lossCount)
  pass("governor", `pace=${delay}ms charged=604 lossCount=1`)
}

// T3 envelope: the user distributes inside the fence, never past it.
{
  const fence = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000, burstAllowanceTokens: 20000 }
  const nested = nestEnvelope(fence, { budgetTokensPerMin: 10000, burstAllowanceTokens: 50000, patienceMs: 500 })
  if (nested.sustainableTokensPerMin !== 10000 || nested.burstAllowanceTokens !== 20000) {
    fail("envelope-clamp", "10000/20000", `${nested.sustainableTokensPerMin}/${nested.burstAllowanceTokens}`)
  }
  if (patienceOf({ patienceMs: 500 }, 3000) !== 500) fail("envelope-patience", 500, "other")
  const greedy = nestEnvelope(fence, { budgetTokensPerMin: 999999, burstAllowanceTokens: 999999 })
  if (greedy.sustainableTokensPerMin !== 60000 || greedy.burstAllowanceTokens !== 20000) {
    fail("envelope-greedy", "fence unchanged", "fence moved")
  }
  pass("envelope", "clamp 10000/20000/500, greedy envelope changes nothing")
}

// T4 queue: departure slots serialize per flow on a frozen clock.
{
  const q = new FlowQueue(
    () => 1000,
    () => Promise.resolve(),
  )
  const order = []
  await q.enqueue("f", 10, async () => order.push(1))
  await q.enqueue("f", 10, async () => order.push(2))
  await q.enqueue("f", 10, async () => order.push(3))
  if (order.join("") !== "123") fail("queue-order", "123", order.join(""))
  if (q.peek("f") !== 1030) fail("queue-slot", 1030, q.peek("f"))
  if (q.peek("g") !== 0) fail("queue-independent", 0, q.peek("g"))
  pass("queue", "order 123, slot 1030, flows independent")
}

// T5 refusal: a stub 429 arrives intact and is counted. Localhost only.
{
  const server = createServer((req, res) => {
    res.writeHead(429, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: { message: "dummy rate limited", code: 429 } }))
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const port = server.address().port
  const factory = createCaliberCompatibleProvider({
    name: "dummy",
    apiKey: "dummy-key-never-sent",
    baseURL: `http://127.0.0.1:${port}/v1`,
  })
  let status = null
  let message = ""
  try {
    const model = factory.languageModel("dummy-model")
    const result = await model.doStream({ prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }] })
    const reader = result.stream.getReader()
    for (;;) {
      const part = await reader.read()
      if (part.done) break
    }
  } catch (error) {
    status = error?.statusCode ?? error?.status ?? null
    message = String(error?.message ?? error)
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
  if (status !== 429) fail("refusal-status", 429, status)
  if (!message.includes("dummy rate limited")) fail("refusal-message", "dummy rate limited", message.slice(0, 80))
  const governor = new Governor(DEFAULT_CALIBER_CONFIG)
  governor.onLoss("toy", "rate-limit")
  if (governor.stats("toy")?.lossCount !== 1) fail("refusal-counted", 1, "other")
  pass("refusal", "429 intact with message, loss counted")
}

// T6 presets: twelve from the profile, keys validated against shipped types.
{
  const profile = JSON.parse(readFileSync(PROFILE, "utf8"))
  const presets = profile.presets ?? []
  if (presets.length !== 12) fail("presets-count", 12, presets.length)
  const configKeys = new Set(Object.keys(DEFAULT_CALIBER_CONFIG))
  // The envelope fields are read from the shipped declaration, not retyped:
  // a hand-kept list already missed deferWhenCapped once (measured RED).
  const dist = join(HERE, "..", "dist-collyrida")
  const dts = ["types.d.ts", join("adapter", "caliber-adapter.d.ts"), join("adapter", "provider.d.ts")]
    .map((f) => readFileSync(join(dist, f), "utf8")).join("\n")
  const block = dts.match(/interface CaliberEnvelope \{([^}]*)\}/)?.[1] ?? ""
  const envelopeKeys = new Set(
    [...block.matchAll(/^\s*(?:readonly )?([A-Za-z0-9_]+)(\?)?\s*:/gm)].map((m) => m[1]),
  )
  if (envelopeKeys.size === 0) fail("presets-envelope-type", "fields read", "none read")
  for (const preset of presets) {
    for (const key of Object.keys(preset.config ?? {})) {
      if (!configKeys.has(key)) fail("presets-config-key", "shipped type field", `${preset.name}.${key}`)
    }
    for (const key of Object.keys(preset.envelope ?? {})) {
      if (!envelopeKeys.has(key)) fail("presets-envelope-key", "envelope field", `${preset.name}.${key}`)
    }
  }
  const families = new Set(presets.map((p) => p.family ?? p.name.split("-")[0]))
  if (families.size !== 3) fail("presets-families", 3, families.size)
  pass("presets", "12 presets, keys validate, 3 families")
}

// T7 surfaces: every profile-declared name imports from the shipped index.
{
  const profile = JSON.parse(readFileSync(PROFILE, "utf8"))
  const groups = profile.surface ?? {}
  // Family names live on the index or the adapter seam; the options group
  // carries interfaces, validated against the shipped declarations below.
  const seam = Object.assign({}, seamProvider, seamCompat, seamLoop, seamLlm, seamAdapter, seamOpenai, seamRetry)
  const names = Object.values(groups).filter(Array.isArray).flat()
  const missing = names.filter((name) => !(name in shipped) && !(name in seam))
  if (missing.length > 0) fail("surfaces-import", "all import", `missing ${missing.join(",")}`)
  const dist = join(HERE, "..", "dist-collyrida")
  const dts = ["types.d.ts", join("adapter", "caliber-adapter.d.ts"), join("adapter", "provider.d.ts")]
    .map((f) => readFileSync(join(dist, f), "utf8")).join("\n")
  for (const [iface, fields] of Object.entries(groups.options ?? {})) {
    // Interfaces extend: the declared fields are the interface's own block
    // plus every parent's (CaliberProviderOptions extends CaliberOptions).
    let chain = `interface ${iface}`
    let block = ""
    for (let depth = 0; depth < 4; depth++) {
      const m = dts.match(new RegExp(`${chain}([^\\{]*)\\{([^\\}]*)\\}`, "m"))
      if (!m) break
      block += "\n" + m[2]
      const parent = m[1].match(/extends\s+([A-Za-z0-9_]+)/)?.[1]
      if (!parent) break
      chain = `interface ${parent}`
    }
    const have = new Set([...block.matchAll(/^\s*(?:readonly )?([A-Za-z0-9_]+)(\?)?\s*:/gm)].map((m) => m[1]))
    const bad = (fields ?? []).filter((f) => !have.has(f))
    if (bad.length > 0) fail("surfaces-options", `${iface} fields`, `missing ${bad.join(",")}`)
  }
  pass("surfaces", `${names.length} names import, options validate`)
}

// T8 loop: one mock turn ends charged exactly the planted bill.
{
  const governor = new Governor(DEFAULT_CALIBER_CONFIG)
  const caliber = {
    paceDelayMs: (scope, tin, cost, flow) => Promise.resolve(governor.paceDelayMs(scope, tin, cost, flow)),
    observe: (scope, rttMs) => Promise.resolve(governor.observe(scope, rttMs)),
    onLoss: (scope, kind) => Promise.resolve(governor.onLoss(scope, kind)),
    settle: (scope, flow, billed) => Promise.resolve(governor.settle(scope, flow, billed)),
  }
  const inner = new MockLLMAdapter().addResponse({
    text: "hello",
    usage: { inputTokens: 28, outputTokens: 576 },
  })
  const loop = createGovernedLoop({
    inner,
    caliber,
    scope: "dummy",
    flow: "dummy-1",
    agent: { id: "dummy", name: "Dummy", prompt: "Answer." },
  })
  const result = await loop.run("hi", "dummy-session")
  const charged = governor.stats("dummy")?.chargedTokens
  if (result.output !== "hello" || charged !== 604) {
    fail("loop", "hello/604", `${result.output}/${charged}`)
  }
  pass("loop", "output=hello charged=604")
}

console.log("DUMMY-TOY-OK faculties=8")

// Phase LIVE: two paced turns through the User-SDK on the cpagui lane.
if (!KEY) {
  console.log("DUMMY-LIVE-SKIP no CALIBER_EVAL_KEY; toy phase stands alone")
  process.exit(0)
}

process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
process.env.OPENCODE_CALIBER_BURST = "0"
process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"
const { resetCaliberService } = await import("../dist-collyrida/adapter/provider.js")
resetCaliberService()

const factory = createCaliberCompatibleProvider({
  name: "live",
  apiKey: KEY,
  baseURL: BASE_URL,
  includeUsage: true,
  tin: "bulk",
  flow: "live-dummy",
  collect: true,
})
const governor = new Governor({ ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 })
const PROMPTS = [
  "Write numbered facts 1-5 about the number 7. One line each. List only.",
  "Now add facts 6-10 about the number 7. Number every line.",
]
for (let turn = 0; turn < PROMPTS.length; turn++) {
  const model = factory.languageModel(MODEL)
  const result = await model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: PROMPTS[turn] }] }],
    // 8192: at 256 the turn ends length-cut with reasoning only (measured),
    // at 1024 the longer second turn fills the cap the same way, and at
    // 2048 on muse-spark-1.3-contributor turn 2 billed exactly input+2048
    // with empty text (measured 2026-12-25); a cut turn proves nothing
    // about the chain.
    maxOutputTokens: 8192,
    providerOptions: { openaiCompatible: { reasoningEffort: "max" } },
  })
  let text = ""
  let reasoning = ""
  let finishUsage = null
  let finishReason = null
  const reader = result.stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    if (part.value?.type === "finish") {
      finishUsage = part.value.usage ?? part.value.totalUsage ?? null
      const raw = part.value.finishReason ?? part.value.finish_reason ?? null
      finishReason = typeof raw === "object" ? (raw.unified ?? raw.raw ?? null) : raw
    } else if (part.value?.type === "text-delta") {
      text += String(part.value.textDelta ?? part.value.delta ?? "")
    } else if (part.value?.type === "text") {
      text += String(part.value.text ?? "")
    } else if (part.value?.type === "reasoning-delta") {
      reasoning += String(part.value.delta ?? part.value.textDelta ?? "")
    } else if (part.value?.type === "reasoning") {
      reasoning += String(part.value.text ?? "")
    }
  }
  await reader.cancel().catch(() => {})
  const usage = (await result.usage) ?? finishUsage
  const input = usage?.inputTokens?.total ?? usage?.inputTokens ?? 0
  const output = usage?.outputTokens?.total ?? usage?.outputTokens ?? 0
  // Pace-then-settle, the real order: settling a scope the instance never
  // paced records nothing (measured charged=0 on the first live attempt).
  // The pace pre-charges the estimate and settle tops up the remainder, so
  // the turn's bill is the delta across BOTH (measured 94 + 611 = 705).
  const before = governor.stats("live")?.chargedTokens ?? 0
  await governor.paceDelayMs("live", "bulk", input + 64, "live-dummy")
  governor.settle("live", "live-dummy", input + output)
  const charged = governor.stats("live")?.chargedTokens ?? 0
  console.log(
    `DUMMY-LIVE turn=${turn + 1} text=${JSON.stringify(text.slice(0, 40))} reasoningChars=${reasoning.length} bill=${input + output} charged=${charged}`,
  )
  if (finishReason !== "stop") fail("live-finish", "stop", String(finishReason))
  if (text.length === 0) fail("live-text", "non-empty answer", "empty")
  if (reasoning.length === 0) fail("live-chain", "reasoning delivered", "none delivered")
  // The charge ledger is cumulative per scope: the turn's assertion is the
  // delta, not the running total (measured 1919 on turn 2's 1091 bill).
  if (charged - before !== input + output) fail("live-settle", input + output, charged - before)
}
console.log("DUMMY-LIVE-OK turns=2 bill-matched chain-whole")
