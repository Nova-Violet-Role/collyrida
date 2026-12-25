// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: what the window costs a fleet over a long run.
//
// One question, one instrument: a fleet of sessions with growing context runs
// for many virtual minutes, once unpaced and once through one Cluster root.
// The unpaced arm refuses, retries, and re-sends whole contexts; the paced arm
// waits instead. The provider counts arrivals — retries included — because a
// retry storm is load it must absorb. Time is virtual; the provider is a MODEL.
// Rate shaping only; billing settlement is not exercised here.
//
// Boundary, measured 2026-12-22: contexts stay under what the 10 s pace cap can
// repay (10 000 tokens at 60 000 tpm). Above that a single send outruns the
// debt floor and the provider refuses again — the floor's documented trade-off,
// not the window's. That escape is a separate result, not part of these arms.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Cluster } from "../src/caliber/cluster.ts"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_LONGRUN_JSON ?? join(HERE, "prov-longrun.json")

const SUSTAINABLE = Number(process.env.PROV_SUSTAINABLE_TPM ?? 60_000)
const BURST = Number(process.env.PROV_BURST_TOKENS ?? 20_000)
const OVERLOAD_AT = Number(process.env.PROV_OVERLOAD_TPM ?? 90_000)
const BASE_RTT_MS = Number(process.env.PROV_BASE_RTT_MS ?? 400)
const ENDPOINTS = Number(process.env.PROV_LONGRUN_ENDPOINTS ?? 4)
const TURNS = Number(process.env.PROV_LONGRUN_TURNS ?? 24)
const BASE_CTX = Number(process.env.PROV_LONGRUN_BASE_CTX ?? 2_000)
const CTX_GROWTH = Number(process.env.PROV_LONGRUN_CTX_GROWTH ?? 200)
const RETRIES = Number(process.env.PROV_LONGRUN_RETRIES ?? 2)
const RETRY_WAIT_MS = Number(process.env.PROV_LONGRUN_RETRY_WAIT ?? 1_000)
const SEND_GAP_MS = Number(process.env.PROV_LONGRUN_SEND_GAP ?? 50)

const CFG = {
  ...DEFAULT_CALIBER_CONFIG,
  sustainableTokensPerMin: SUSTAINABLE,
  burstAllowanceTokens: BURST,
  interactiveNeverPaced: false,
}

const WINDOW_MS = 60_000
const scopeOf = (i) => `https://fleet-ep-${i}.example/v1/chat/completions`
const ctxOf = (t) => BASE_CTX + t * CTX_GROWTH

const makeClock = () => {
  let now = 0
  return { now: () => now, advance: (ms) => (now += Math.max(0, ms)) }
}

const makeProvider = (clock, overloadAt = OVERLOAD_AT) => {
  const arrivals = []
  return (tokens) => {
    const now = clock.now()
    arrivals.push({ at: now, tokens })
    while (arrivals.length > 0 && now - arrivals[0].at > WINDOW_MS) arrivals.shift()
    const rate = arrivals.reduce((sum, item) => sum + item.tokens, 0)
    if (rate > overloadAt) return { status: 429, rttMs: BASE_RTT_MS, rate }
    const load = rate / SUSTAINABLE
    const rttMs = Math.round(BASE_RTT_MS * (1 + 3 * Math.max(0, load - 1)))
    return { status: 200, rttMs, rate }
  }
}

const runArm = (name) => {
  const clock = makeClock()
  const provider = makeProvider(clock)
  const cluster = name === "paced" ? new Cluster(CFG, () => clock.now()) : null
  let completed = 0
  let lost = 0
  let refusals = 0
  let retries = 0
  let arrivalsTokens = 0
  let delaySum = 0
  const minuteBuckets = new Map()
  const totalTurns = TURNS * ENDPOINTS
  for (let s = 0; s < totalTurns; s++) {
    const i = s % ENDPOINTS
    const t = Math.floor(s / ENDPOINTS)
    const scope = scopeOf(i)
    const ctx = ctxOf(t)
    let done = false
    for (let attempt = 0; attempt <= RETRIES && !done; attempt++) {
      if (cluster) {
        // Every transmission paces, retries included: each one consumes rate.
        const pace = cluster.delayMs(scope, "bulk", ctx, `p${i}`)
        delaySum += pace
        clock.advance(Math.max(pace, attempt > 0 ? RETRY_WAIT_MS : SEND_GAP_MS))
      } else {
        clock.advance(attempt > 0 ? RETRY_WAIT_MS : SEND_GAP_MS)
      }
      if (attempt > 0) retries += 1
      const outcome = provider(ctx)
      arrivalsTokens += ctx
      const minute = Math.floor(clock.now() / WINDOW_MS)
      minuteBuckets.set(minute, (minuteBuckets.get(minute) ?? 0) + ctx)
      if (cluster) {
        cluster.observe(scope, outcome.rttMs)
        if (outcome.status === 429) cluster.onLoss(scope, "rate-limit")
      }
      if (outcome.status === 200) {
        done = true
        completed += 1
      } else {
        refusals += 1
      }
    }
    if (!done) lost += 1
  }
  const elapsed = Math.max(1, clock.now())
  const minutes = Math.ceil(elapsed / WINDOW_MS)
  let cum = 0
  const series = []
  for (let m = 0; m < minutes; m++) {
    cum += minuteBuckets.get(m) ?? 0
    series.push({ min: m, cumTokens: cum })
  }
  const peak = Math.max(0, ...minuteBuckets.values())
  return {
    turns: totalTurns,
    completed,
    lost,
    refusals,
    retries,
    arrivalsTokens,
    peakTokensPerMin: peak,
    elapsedMs: elapsed,
    meanDelayMs: cluster ? Number((delaySum / totalTurns).toFixed(1)) : 0,
    series,
  }
}

const arms = { unpaced: runArm("unpaced"), paced: runArm("paced") }

const doc = {
  generatedAt: new Date().toISOString(),
  provider: "MODEL: shared queue, 429 past the overload ceiling; virtual clock",
  config: {
    sustainableTokensPerMin: SUSTAINABLE,
    burstAllowanceTokens: BURST,
    overloadAt: OVERLOAD_AT,
    baseRttMs: BASE_RTT_MS,
    endpoints: ENDPOINTS,
    turnsPerEndpoint: TURNS,
    baseCtx: BASE_CTX,
    ctxGrowth: CTX_GROWTH,
    retries: RETRIES,
    retryWaitMs: RETRY_WAIT_MS,
  },
  arms,
}

await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")
console.log(
  `PROV-LONGRUN-OK unpaced=${arms.unpaced.refusals}x429/${arms.unpaced.lost}lost paced=${arms.paced.refusals}x429/${arms.paced.lost}lost path=${OUT_PATH}`,
)
