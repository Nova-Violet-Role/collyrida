// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: the fleet ceiling under N endpoints.
//
// One question, one instrument: N endpoints each believe they may spend the full
// sustainable rate, so without a shared ceiling the fleet spends N times the
// budget. Two arms measure the fix: `separate` gives each endpoint its own
// Governor, `rooted` charges every endpoint through one Cluster root.
//
// The provider is a MODEL, not a real endpoint: latency climbs past what it
// will sustain, and past a hard ceiling it refuses with 429. Time is virtual.
// This measures RATE shaping only; billing settlement (pace/settle/forgive) is
// the single-bill story and is deliberately not exercised here.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Governor } from "../src/caliber/governor.ts"
import { Cluster } from "../src/caliber/cluster.ts"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_FLEET_JSON ?? join(HERE, "prov-fleet.json")

const SUSTAINABLE = Number(process.env.PROV_SUSTAINABLE_TPM ?? 60_000)
const BURST = Number(process.env.PROV_BURST_TOKENS ?? 20_000)
const OVERLOAD_AT = Number(process.env.PROV_OVERLOAD_TPM ?? 90_000)
const BASE_RTT_MS = Number(process.env.PROV_BASE_RTT_MS ?? 400)
const COST = Number(process.env.PROV_COST_TOKENS ?? 1_200)
const SENDS = Number(process.env.PROV_SENDS_PER_ENDPOINT ?? 40)
const NS = (process.env.PROV_N_LIST ?? "1,2,4,8").split(",").map(Number)

const CFG = {
  ...DEFAULT_CALIBER_CONFIG,
  sustainableTokensPerMin: SUSTAINABLE,
  burstAllowanceTokens: BURST,
  interactiveNeverPaced: false,
}

const WINDOW_MS = 60_000
const scopeOf = (i) => `https://fleet-ep-${i}.example/v1/chat/completions`

const makeClock = () => {
  let now = 0
  return { now: () => now, advance: (ms) => (now += Math.max(0, ms)) }
}

// One provider shared by the whole fleet in a run: it sees combined arrivals,
// so the N-times-budget error lands here as refusals.
const makeProvider = (clock, overloadAt = OVERLOAD_AT) => {
  const arrivals = []
  return () => {
    const now = clock.now()
    arrivals.push({ at: now, tokens: COST })
    while (arrivals.length > 0 && now - arrivals[0].at > WINDOW_MS) arrivals.shift()
    const rate = arrivals.reduce((sum, item) => sum + item.tokens, 0)
    if (rate > overloadAt) return { status: 429, rttMs: BASE_RTT_MS, rate }
    const load = rate / SUSTAINABLE
    const rttMs = Math.round(BASE_RTT_MS * (1 + 3 * Math.max(0, load - 1)))
    return { status: 200, rttMs, rate }
  }
}

const runArm = (name, n) => {
  const clock = makeClock()
  const provider = makeProvider(clock)
  const governors = name === "separate" ? Array.from({ length: n }, () => new Governor(CFG, () => clock.now())) : null
  const cluster = name === "rooted" ? new Cluster(CFG, () => clock.now()) : null
  let losses = 0
  let successes = 0
  let rttSum = 0
  let delaySum = 0
  let pacedSends = 0
  const sends = SENDS * n
  for (let s = 0; s < sends; s++) {
    const i = s % n
    const scope = scopeOf(i)
    const pace =
      name === "separate"
        ? governors[i].paceDelayMs(scope, "bulk", COST, `p${i}`)
        : cluster.delayMs(scope, "bulk", COST, `p${i}`)
    delaySum += pace
    if (pace > 0) pacedSends += 1
    clock.advance(Math.max(pace, 1))
    const outcome = provider()
    if (name === "separate") {
      governors[i].observe(scope, outcome.rttMs)
      if (outcome.status === 429) governors[i].onLoss(scope, "rate-limit")
    } else {
      cluster.observe(scope, outcome.rttMs)
      if (outcome.status === 429) cluster.onLoss(scope, "rate-limit")
    }
    if (outcome.status === 200) {
      successes += 1
      rttSum += outcome.rttMs
    } else losses += 1
  }
  const elapsed = Math.max(1, clock.now())
  const row = {
    n,
    sends,
    losses,
    lossPct: Number(((losses / sends) * 100).toFixed(1)),
    elapsedMs: elapsed,
    meanRttMs: successes > 0 ? Math.round(rttSum / successes) : null,
    meanDelayMs: Number((delaySum / sends).toFixed(1)),
    pacedSends,
    offeredTokensPerMin: Math.round(((sends * COST) / elapsed) * 60_000),
    admittedTokensPerMin: Math.round(((successes * COST) / elapsed) * 60_000),
  }
  if (cluster) row.endRootTokens = Math.round(cluster.state().tokens)
  return row
}

const arms = {}
for (const name of ["separate", "rooted"]) {
  arms[name] = NS.map((n) => runArm(name, n))
}

const doc = {
  generatedAt: new Date().toISOString(),
  provider: "MODEL: shared queue, 429 past the overload ceiling; virtual clock",
  config: { sustainableTokensPerMin: SUSTAINABLE, burstAllowanceTokens: BURST, overloadAt: OVERLOAD_AT, baseRttMs: BASE_RTT_MS, costTokens: COST, sendsPerEndpoint: SENDS },
  arms,
}

await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")
console.log(`PROV-FLEET-OK N=${NS.join(",")} arms=separate,rooted path=${OUT_PATH}`)
