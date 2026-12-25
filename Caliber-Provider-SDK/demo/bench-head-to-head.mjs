// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Head-to-head: the same traffic through an ungoverned client and a Caliber
// governed one, against one simulated provider. This is the instrument behind
// the claim "better than the SDK it adapts".
//
// The provider model is hostile in the way real providers are: latency rises
// with sustained rate, and past a threshold it returns 429. That is the regime
// where pacing either helps or does not.
//
// Time is virtual: the queue's clock and sleep are injected, so the run costs
// milliseconds and the delays are the numbers the governor actually asked for.
import { Effect } from "effect"
import { Caliber } from "../src/caliber/service.ts"
import { caliberFetch, FlowQueue } from "../adapter/caliber-adapter.ts"

const SUSTAINABLE = 60_000
const OVERLOAD_AT = 90_000 // tokens/min: 1.5x sustainable, so one request fits and two do not
const TURNS = 400
const COST = 1_200

const makeProvider = (clock) => async () => {
  const now = clock.now()
  clock.arrivals = clock.arrivals.filter((t) => now - t < 1_000)
  clock.arrivals.push(now)
  const rate = clock.arrivals.length * COST * 60
  clock.now() // no-op
  if (rate > OVERLOAD_AT) return new Response("{}", { status: 429 })
  return new Response("{}", { status: 200 })
}

const run = async (label, governed) => {
  let t = 0
  const clock = { now: () => t, arrivals: [] }
  const provider = makeProvider(clock)

  const service = Effect.runSync(
    Effect.provide(
      Caliber.Service,
      Caliber.layerWith({
        enabled: true,
        sustainableTokensPerMin: SUSTAINABLE,
        burstAllowanceTokens: 20_000,
        targetLatencyMs: 400,
      }),
    ),
  )
  const queue = new FlowQueue(
    () => t,
    async (ms) => {
      t += ms
    },
  )
  const send = governed ? caliberFetch(provider, service, queue) : provider

  let losses = 0
  const start = t
  for (let i = 0; i < TURNS; i++) {
    const res = await send("https://api.example.com/v1/chat", {
      method: "POST",
      headers: governed ? { "x-caliber-tin": "bulk", "x-caliber-flow": "f1" } : {},
      body: "x".repeat(COST * 4),
    })
    if (res.status !== 200) losses++
    // the ungoverned client fires as fast as it can: advance 20ms per turn
    if (!governed) t += 20
  }
  const elapsed = Math.max(1, t - start)
  return {
    label,
    losses,
    lossRate: (losses / TURNS) * 100,
    throughput: Math.round((TURNS / elapsed) * 1000),
    elapsedMs: elapsed,
  }
}

const plain = await run("ungoverned", false)
const governed = await run("caliber   ", true)

console.log("")
console.log("client      losses  loss%   req/s   elapsed_ms")
for (const r of [plain, governed]) {
  console.log(
    `${r.label}  ${String(r.losses).padStart(6)}  ${r.lossRate.toFixed(1).padStart(5)}  ${String(r.throughput).padStart(5)}  ${String(r.elapsedMs).padStart(10)}`,
  )
}
console.log("")
console.log(
  governed.losses < plain.losses
    ? `VERDICT: caliber loses fewer (${plain.losses} -> ${governed.losses})`
    : `VERDICT: no improvement (${plain.losses} -> ${governed.losses})`,
)
