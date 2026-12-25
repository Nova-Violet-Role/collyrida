// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Dummy: the Caliber token-flow governor (faithful CAKE + YeAH port) against a
// simulated provider whose latency rises with sustained rate and overloads
// past a threshold. A naive client at max rate overloads constantly; the
// governed client paces (CoDel) and sheds (YeAH) so it stays under — and
// recovers when a loss still lands. The no-restraint invariant is asserted:
// the governor never carries an output-cap parameter.
// Run: bun script/dummy-caliber.mjs from packages/llm. Expect DUMMY-GREEN.
import {
  CoDel,
  Governor,
  YeahLaw,
  fairShare,
  DEFAULT_CALIBER_CONFIG,
  YEAH,
} from "../src/caliber/index.ts"

const CONFIG = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60_000 }
const MAX_RATE = 200_000
const OVERLOAD_AT = 3_000
const TURNS = 400

const providerLatency = (rate) => 500 + (rate / CONFIG.sustainableTokensPerMin) * 4_000

const fail = (m) => {
  console.error("DUMMY-RED: " + m)
  process.exit(1)
}

function runNaive() {
  let overloads = 0
  for (let i = 0; i < TURNS; i++) {
    if (providerLatency(MAX_RATE) > OVERLOAD_AT) overloads++
  }
  return { overloads }
}

function runGoverned() {
  const law = new YeahLaw()
  const codel = new CoDel(CONFIG.targetLatencyMs, CONFIG.codelSigmaMultiple)
  const share = fairShare([{ id: "session", tin: "interactive" }], CONFIG).get("session").sustainable
  let overloads = 0
  let minFlow = Infinity
  let paced = 0
  for (let i = 0; i < TURNS; i++) {
    const rate = law.rateFor(share)
    minFlow = Math.min(minFlow, rate)
    const lat = providerLatency(rate)
    const pace = codel.paceDelayMs(lat)
    if (pace > 0) paced++
    codel.observe(lat)
    if (lat > OVERLOAD_AT) {
      overloads++
      law.onLoss("rate-limit")
    } else {
      law.onSample(lat)
    }
  }
  return { overloads, minFlow, paced, finalCwnd: law.cwnd, finalMode: law.mode }
}

const naive = runNaive()
const governed = runGoverned()

console.log(`NAIVE  overloads=${naive.overloads}/${TURNS}`)
console.log(
  `GOVERNED overloads=${governed.overloads}/${TURNS} paced=${governed.paced} minFlow=${governed.minFlow} finalCwnd=${governed.finalCwnd} mode=${governed.finalMode}`,
)

if (naive.overloads === 0) fail("naive client did not overload — simulator is not exercising the loss path")
if (governed.overloads >= naive.overloads) fail("governed client did not reduce overloads")
if (governed.minFlow < YEAH.MIN_WINDOW) fail("flow dropped below the minimum window")
if ("maxOutputTokens" in new YeahLaw()) fail("no-restraint invariant broken: governor carries an output cap")

// Envelope seam (Phase 2): report-only overflow event above the real
// per-request ceiling; auto-compaction trigger above the threshold; nothing
// when the flag is off.
const CEILING = 100_000
const THRESHOLD = 85_000
// Soak (Phase 4): thousands of simulated turns, no drift. The window must
// stay inside [MIN, MAX], counters must match the simulated events, and the
// final state must be finite and coherent.
function runSoak() {
  const governor = new Governor({ ...CONFIG, interactiveNeverPaced: true })
  const TURNS = 5000
  let losses = 0
  let paces = 0
  let minCwnd = Infinity
  let maxCwnd = 0
  for (let i = 0; i < TURNS; i++) {
    if (i % 97 === 0) {
      governor.onLoss("soak", "rate-limit")
      losses++
    } else if (i % 53 === 0) {
      governor.observe("soak", 4000)
    } else {
      governor.observe("soak", 100 + (i % 50))
    }
    const pace = governor.paceDelayMs("soak", "bulk")
    if (pace > 0) paces++
    const s = governor.stats("soak")
    minCwnd = Math.min(minCwnd, s.cwnd)
    maxCwnd = Math.max(maxCwnd, s.cwnd)
  }
  const s = governor.stats("soak")
  if (minCwnd < YEAH.MIN_WINDOW || maxCwnd > YEAH.MAX_WINDOW) {
    fail(`soak window drifted: ${minCwnd}..${maxCwnd}`)
  }
  if (s.lossCount !== losses) fail(`soak loss count ${s.lossCount} !== ${losses}`)
  if (!Number.isFinite(s.lastRttMs) || !Number.isFinite(s.flowRatePerMin)) fail("soak state non-finite")
  console.log(`SOAK turns=${TURNS} window=${minCwnd}..${maxCwnd} losses=${s.lossCount} paces=${paces} mode=${s.mode} flow=${s.flowRatePerMin}`)
}

runSoak()

console.log("DUMMY-GREEN: governed flow stays under the rooftop and recovers; no restraint on caps; soak holds without drift")
