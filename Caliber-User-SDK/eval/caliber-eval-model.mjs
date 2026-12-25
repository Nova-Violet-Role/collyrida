// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Evaluation of the flow layer, driven through the real modules.
//
// Two questions, one instrument:
//
//   1. As application demand rises, what fraction of requests does the provider
//      refuse? Answered by a sweep of burst size against a provider model that
//      queues and then returns 429, with each arm paced by a different piece of
//      the real implementation.
//   2. What does each piece actually do? Answered by recording the window, the
//      fair shares, the two pace signals and the Reno/Vegas response from the
//      same modules the product ships.
//
// The provider is a MODEL, not a real endpoint. It is stated in the output so a
// reader can never mistake the loss figures for observed production loss. Time
// is virtual: the clock is injected, so a sweep costs milliseconds and every
// delay is the number the code actually asked for.
import { Governor } from "../src/caliber/governor.ts"
import { YeahLaw } from "../src/caliber/yeah.ts"
import { CoDel } from "../src/caliber/codel.ts"
import { fairShare } from "../src/caliber/cake.ts"
import { FlowQueue } from "../src/caliber/adapter/caliber-adapter.ts"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"
import { join } from "node:path"

const SUSTAINABLE = Number(process.env.EVAL_SUSTAINABLE_TPM ?? 60_000)
const OVERLOAD_AT = Number(process.env.EVAL_OVERLOAD_TPM ?? 90_000)
const BASE_RTT_MS = Number(process.env.EVAL_BASE_RTT_MS ?? 400)
const COST = Number(process.env.EVAL_COST_TOKENS ?? 1_200)
const DEMAND = [8, 16, 24, 32, 48, 64, 96, 128, 192, 256]
const CONCURRENCY = [1, 2, 4, 8]

const CFG = {
  ...DEFAULT_CALIBER_CONFIG,
  sustainableTokensPerMin: SUSTAINABLE,
  burstAllowanceTokens: Number(process.env.EVAL_BURST_TOKENS ?? 20_000),
  targetLatencyMs: 400,
  interactiveNeverPaced: false,
}

const SCOPE = "https://provider.model/v1/chat/completions"
const WINDOW_MS = 60_000

// A provider that behaves the way a saturated one does: latency climbs once the
// offered rate passes what it will sustain, and past a hard ceiling it refuses.
const makeProvider = (clock, overloadAt = OVERLOAD_AT) => {
  const arrivals = []
  return async () => {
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

const makeClock = () => {
  let now = 0
  return { now: () => now, advance: (ms) => (now += Math.max(0, ms)) }
}

// Each arm sends the same number of requests of the same size. What differs is
// the policy that decides when the next one may leave.
const arms = {
  ungoverned: (clock, provider) => async () => {
    const outcome = await provider()
    clock.advance(1)
    return outcome
  },

  queueOnly: (clock, provider) => {
    const queue = new FlowQueue(
      () => clock.now(),
      async (ms) => clock.advance(ms),
    )
    const spacing = Math.round((COST / SUSTAINABLE) * 60_000)
    return async () => queue.enqueue("f0", spacing, async () => provider())
  },

  reno: (clock, provider) => {
    const baseRate = (SUSTAINABLE / COST) * 60_000
    let rate = baseRate
    return async () => {
      clock.advance(Math.round(60_000 / Math.max(1, rate)))
      const outcome = await provider()
      rate = outcome.status === 200 ? rate + baseRate * 0.05 : Math.max(1, rate * 0.5)
      return outcome
    }
  },

  vegas: (clock, provider) => {
    const law = new YeahLaw()
    const codel = new CoDel(CFG.targetLatencyMs, CFG.codelSigmaMultiple)
    let lastRtt = 0
    return async () => {
      const rate = Math.max(1, law.rateFor(SUSTAINABLE)) / 60_000
      const codelPace = lastRtt > 0 ? codel.paceDelayMs(lastRtt) : 0
      clock.advance(Math.max(codelPace, Math.round(COST / Math.max(1e-9, rate))))
      const outcome = await provider()
      lastRtt = outcome.rttMs
      law.onSample(outcome.rttMs)
      codel.observe(outcome.rttMs)
      return outcome
    }
  },

  caliber: (clock, provider) => {
    const governor = new Governor(CFG, () => clock.now())
    const queue = new FlowQueue(
      () => clock.now(),
      async (ms) => clock.advance(ms),
    )
    return async () => {
      const pace = governor.paceDelayMs(SCOPE, "bulk", COST, "f0")
      return queue.enqueue("f0", pace, async () => {
        const outcome = await provider()
        governor.observe(SCOPE, outcome.rttMs)
        if (outcome.status === 429) governor.onLoss(SCOPE, "rate-limit")
        return outcome
      })
    }
  },

  // The governor computes the delay but nothing reserves a departure slot. This
  // is the "advice, not control" shape: every concurrent caller reads the same
  // bucket, sleeps the same amount, and they leave together.
  caliberNoQueue: (clock, provider) => {
    const governor = new Governor(CFG, () => clock.now())
    return async () => {
      const pace = governor.paceDelayMs(SCOPE, "bulk", COST, "f0")
      if (pace > 0) clock.advance(pace)
      const outcome = await provider()
      governor.observe(SCOPE, outcome.rttMs)
      if (outcome.status === 429) governor.onLoss(SCOPE, "rate-limit")
      return outcome
    }
  },
}

const runArm = async (name, demand, overloadAt = OVERLOAD_AT) => {
  const clock = makeClock()
  const provider = makeProvider(clock, overloadAt)
  const send = arms[name](clock, provider)
  let losses = 0
  let rttSum = 0
  let successes = 0
  const start = clock.now()
  for (let i = 0; i < demand; i++) {
    const outcome = await send()
    if (outcome.status === 200) {
      successes += 1
      rttSum += outcome.rttMs
    } else losses += 1
  }
  const elapsed = Math.max(1, clock.now() - start)
  return {
    demand,
    losses,
    lossPct: Number(((losses / demand) * 100).toFixed(1)),
    elapsedMs: elapsed,
    meanRttMs: successes > 0 ? Math.round(rttSum / successes) : null,
    perMinute: Number(((demand / elapsed) * 60_000).toFixed(1)),
    offeredTokensPerMin: Math.round((demand * COST / elapsed) * 60_000),
    offeredRatio: Number((((demand * COST) / elapsed) * 60_000 / SUSTAINABLE).toFixed(2)),
  }
}

// --- component series, each from the module that owns it -------------------

const windowSeries = () => {
  const law = new YeahLaw()
  const series = []
  const record = (step, note) =>
    series.push({ step, cwnd: law.cwnd, mode: law.mode, note })
  record(0, "start")
  for (let i = 1; i <= 12; i++) {
    law.onSample(BASE_RTT_MS)
    record(i, "clean sample")
  }
  for (let i = 13; i <= 24; i++) {
    law.onSample(BASE_RTT_MS * 3)
    record(i, "congested sample")
  }
  for (let i = 25; i <= 30; i++) {
    law.onLoss("rate-limit")
    record(i, "loss")
  }
  for (let i = 31; i <= 40; i++) {
    law.onSample(BASE_RTT_MS)
    record(i, "recovery")
  }
  return series
}

const shareSeries = () => {
  const mixes = [
    { label: "interactive only", flows: [{ id: "a", tin: "interactive" }] },
    {
      label: "interactive + bulk",
      flows: [
        { id: "a", tin: "interactive" },
        { id: "b", tin: "bulk" },
      ],
    },
    {
      label: "interactive + bulk + probe",
      flows: [
        { id: "a", tin: "interactive" },
        { id: "b", tin: "bulk" },
        { id: "c", tin: "probe" },
      ],
    },
  ]
  return mixes.map((mix) => {
    const shares = fairShare(mix.flows, CFG)
    const rows = [...shares.entries()].map(([id, share]) => ({
      id,
      tin: mix.flows.find((f) => f.id === id).tin,
      sustainable: share.sustainable,
      burst: share.burst,
    }))
    return {
      label: mix.label,
      rows,
      total: rows.reduce((sum, row) => sum + row.sustainable, 0),
      pool: CFG.sustainableTokensPerMin,
    }
  })
}

// The pace is the larger of two signals. Isolate them by giving one governor a
// cost and no latency samples, and the other latency and no cost — then the
// recorded value is that signal alone.
const paceSeries = () => {
  const costs = [0, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000]
  const debtOnly = costs.map((cost) => {
    const clock = makeClock()
    const governor = new Governor(CFG, () => clock.now())
    return { cost, delayMs: governor.paceDelayMs(SCOPE, "bulk", cost, "f0") }
  })
  const codelOnly = [BASE_RTT_MS, BASE_RTT_MS * 2, BASE_RTT_MS * 4, BASE_RTT_MS * 8].map((rtt) => {
    const clock = makeClock()
    const governor = new Governor(CFG, () => clock.now())
    for (let i = 0; i < 8; i++) governor.observe(SCOPE, BASE_RTT_MS)
    governor.observe(SCOPE, rtt)
    return { rttMs: rtt, delayMs: governor.paceDelayMs(SCOPE, "bulk", 0, "f0") }
  })
  return { debtOnly, codelOnly }
}

// Two controllers meeting the same congestion episode: one that only reacts to
// refusal (Reno), one that only reacts to rising latency (Vegas).
const renoVegas = () => {
  const steps = 40
  const renoRate = []
  const vegasRate = []
  let reno = SUSTAINABLE
  const law = new YeahLaw()
  const codel = new CoDel(CFG.targetLatencyMs, CFG.codelSigmaMultiple)
  for (let step = 0; step < steps; step++) {
    const congested = step >= 10 && step < 22
    const lossy = step >= 14 && step < 18
    const rtt = congested ? BASE_RTT_MS * 3 : BASE_RTT_MS
    reno = lossy ? Math.max(SUSTAINABLE / 16, reno * 0.5) : reno + SUSTAINABLE * 0.01
    renoRate.push({ step, rate: Math.round(reno) })
    law.onSample(rtt)
    codel.observe(rtt)
    const codelPace = codel.paceDelayMs(rtt)
    const effective = Math.max(1, law.rateFor(SUSTAINABLE)) * (codelPace > 0 ? 0.5 : 1)
    vegasRate.push({ step, rate: Math.round(effective), cwnd: law.cwnd })
  }
  return { renoRate, vegasRate }
}

// --- run -------------------------------------------------------------------

// The queue's contribution is a scheduling fact, so it is measured on the real
// FlowQueue: give it a clock that never moves, ask it for k concurrent slots,
// and record the waits it hands back. The naive shape — sleep the same delay —
// is the control.
const reservationSeries = async () => {
  const DELAY = 500
  const out = []
  for (const k of CONCURRENCY) {
    const queuedWaits = []
    const queue = new FlowQueue(
      () => 0,
      async (ms) => {
        queuedWaits.push(ms)
      },
    )
    await Promise.all(
      Array.from({ length: k }, () => queue.enqueue("f0", DELAY, async () => null)),
    )
    const naiveWaits = Array.from({ length: k }, () => DELAY)
    const span = (list) => Math.max(...list) - Math.min(...list)
    out.push({
      concurrency: k,
      naive: { distinctInstants: new Set(naiveWaits).size, spanMs: span(naiveWaits) },
      queued: { distinctInstants: new Set(queuedWaits).size, spanMs: span(queuedWaits) },
    })
  }
  return out
}

const sweep = {}
for (const name of Object.keys(arms)) {
  sweep[name] = []
  for (const demand of DEMAND) sweep[name].push(await runArm(name, demand))
}

// The rooftop question: as the provider's refusal ceiling falls toward the rate
// it will actually sustain, which client still completes? A governor that sits
// exactly at sustainable keeps working until the ceiling reaches sustainable.
const TIGHTNESS = [3.0, 2.0, 1.75, 1.5, 1.25, 1.0]
const TIGHT_DEMAND = 256
const tightness = {}
for (const name of Object.keys(arms)) {
  tightness[name] = []
  for (const multiple of TIGHTNESS) {
    const overloadAt = Math.round(SUSTAINABLE * multiple)
    const row = await runArm(name, TIGHT_DEMAND, overloadAt)
    tightness[name].push({
      overloadMultiple: multiple,
      overloadTokensPerMin: overloadAt,
      losses: row.losses,
      lossPct: row.lossPct,
      elapsedMs: row.elapsedMs,
    })
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  note: "The provider is a MODEL with a queue and a 429 ceiling, not a live endpoint. Loss figures are modelled, not observed.",
  provider: {
    sustainableTokensPerMin: SUSTAINABLE,
    overloadAtTokensPerMin: OVERLOAD_AT,
    baseRttMs: BASE_RTT_MS,
    costTokensPerRequest: COST,
    windowMs: WINDOW_MS,
  },
  config: CFG,
  demand: DEMAND,
  sweep,
  tightnessDemand: TIGHT_DEMAND,
  tightness,
  components: {
    window: windowSeries(),
    shares: shareSeries(),
    pace: paceSeries(),
    renoVegas: renoVegas(),
    reservation: await reservationSeries(),
  },
}

const out = process.env.EVAL_OUT ?? join(import.meta.dir, "eval-model.json")
await Bun.write(out, JSON.stringify(report, null, 2) + "\n")

console.log(`EVAL-MODEL-OK ${out}`)
console.log("")
console.log("loss% by burst size")
for (const name of Object.keys(sweep)) {
  const row = sweep[name].map((r) => `${r.demand}:${r.lossPct}%`).join("  ")
  console.log(`${name.padEnd(15)} ${row}`)
}
console.log("")
console.log("loss% by provider ceiling (x sustainable), burst 256")
for (const name of Object.keys(tightness)) {
  const row = tightness[name].map((r) => `${r.overloadMultiple}x:${r.lossPct}%`).join("  ")
  console.log(`${name.padEnd(15)} ${row}`)
}
console.log("")
console.log("distinct departure instants under concurrency (delay 500ms each)")
for (const row of report.components.reservation) {
  console.log(
    `k=${row.concurrency}  naive=${row.naive.distinctInstants} span=${row.naive.spanMs}ms  queued=${row.queued.distinctInstants} span=${row.queued.spanMs}ms`,
  )
}
