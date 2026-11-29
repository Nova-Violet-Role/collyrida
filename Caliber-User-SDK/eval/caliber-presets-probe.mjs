import { readFileSync } from "node:fs"
import { Governor } from "D:/OPENCODE-SRC/collyrida/Caliber-User-SDK/dist-collyrida/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "D:/OPENCODE-SRC/collyrida/Caliber-User-SDK/dist-collyrida/types.js"

// What the four cost tiers cost, measured on the congestion axis.
//
// Two mechanism families, and they answer different questions:
//
//   shaping (cake, codel)  — how the rate divides and how long a request waits
//   congestion (yeah)      — the window, set so the provider never reaches refusal
//
// The money is on the second one, in the roadmap's own words: "not in the tokens
// that work, in the tokens that fail. A 429 is a failed turn, a retry, and the
// whole context sent again."
//
// So this probe puts each preset against a provider that refuses when more than
// its ceiling arrives inside a 60 s window, and counts what actually costs:
// refusals, and the context re-sent on each one. The arrival rate is measured at
// the provider — tokens that landed — not the rate the governor declares.
//
// Run: bun eval/caliber-presets-probe.mjs   → expect PRESETS-PROBE-OK

const PROFILE = process.env.CALIBER_PROFILE ?? "D:/OPENCODE-SRC/collyrida/profiles/caliber-user-sdk.profile.json"
const profile = JSON.parse(readFileSync(PROFILE, "utf8"))

const TURN_TOKENS = 604          // measured, eval/eval-billing.json
const CONTEXT_TOKENS = 12000     // a session's context, re-sent on every retry
const PROVIDER_CEILING = 60000   // tokens per 60 s the provider accepts
const WINDOW_MS = 60_000
const TURNS = 120
const TURN_SPACING_MS = 50       // how often the application asks
const BASE_RTT_MS = 120

let clock = 0

const runPreset = (preset) => {
  const config = { ...DEFAULT_CALIBER_CONFIG, ...(preset.config ?? {}) }
  clock = 0
  const governor = new Governor(config, () => clock, preset.envelope)

  const arrivals = []
  const inWindow = (t) => arrivals.filter(([at]) => t - at < WINDOW_MS).reduce((n, [, tok]) => n + tok, 0)

  let accepted = 0
  let refused = 0
  let spent = 0
  let worstRate = 0

  for (let i = 0; i < TURNS; i++) {
    clock += TURN_SPACING_MS
    const r = governor.pace("scope", preset.tin, TURN_TOKENS, preset.flow ?? "f")
    clock += r.delayMs

    if (r.deferred) {
      governor.observe("scope", BASE_RTT_MS)
      continue
    }

    const arriving = inWindow(clock) + TURN_TOKENS
    worstRate = Math.max(worstRate, arriving)

    if (arriving > PROVIDER_CEILING) {
      refused++
      spent += CONTEXT_TOKENS + TURN_TOKENS
      arrivals.push([clock, CONTEXT_TOKENS + TURN_TOKENS])
      governor.onLoss("scope", "rate-limit")
      governor.observe("scope", BASE_RTT_MS * 4)
    } else {
      accepted++
      spent += TURN_TOKENS
      arrivals.push([clock, TURN_TOKENS])
      governor.observe("scope", BASE_RTT_MS)
    }
  }

  const stats = governor.stats("scope")
  return {
    name: preset.name,
    tier: preset.tier,
    accepted,
    refused,
    spent,
    worstRate,
    cwnd: stats?.cwnd ?? 0,
    mode: stats?.mode ?? "none",
  }
}

const rows = profile.presets.map(runPreset).sort((a, b) => a.tier - b.tier)
const byName = new Map(rows.map((r) => [r.name, r]))
let failures = 0

console.log("tier  preset               accepted  refused     spent  peak_rate  cwnd  mode")
for (const r of rows) {
  console.log(
    `${String(r.tier).padStart(4)}  ${r.name.padEnd(20)} ${String(r.accepted).padStart(8)} ${String(r.refused).padStart(8)} ${String(r.spent).padStart(9)} ${String(r.worstRate).padStart(10)} ${String(r.cwnd).padStart(5)}  ${r.mode}`,
  )
}
console.log("")
console.log(`provider ceiling ${PROVIDER_CEILING}/min, ${TURNS} turns, context ${CONTEXT_TOKENS} re-sent per refusal`)
console.log("a MODEL of a provider, not an observed one — the live arm is item 3.3")
console.log("")

// The baseline has no protection, so it must refuse. If it does not, the
// ceiling was never reached and the probe is measuring nothing.
const normal = byName.get("normal-cost")
if (!normal || normal.refused === 0) {
  console.log(`DUMMY-RED: normal-cost refused ${normal?.refused} — the ceiling was never reached, so nothing was measured`)
  failures++
}

// Pacing is what buys the saving: the paced tier must not refuse at all.
const mid = byName.get("mid-cost")
if (!mid || mid.refused !== 0) {
  console.log(`DUMMY-RED: mid-cost refused ${mid?.refused}, but pacing must keep it under the ceiling`)
  failures++
}

// And that must show up as money: the paced tier spends less than the baseline.
if (normal && mid && !(mid.spent < normal.spent)) {
  console.log(`DUMMY-RED: mid-cost spent ${mid.spent}, not less than the baseline's ${normal.spent}`)
  failures++
}

// The whole claim rests on the refusal, so the saving must be large.
if (normal && mid && mid.spent * 2 > normal.spent) {
  console.log(`DUMMY-RED: mid-cost saved too little — ${mid.spent} against ${normal.spent}`)
  failures++
}

// The two cheapest tiers save by sending less, so they must send less.
const major = byName.get("major-low-cost")
const low = byName.get("low-cost")
if (major && low && mid && !(major.spent < low.spent && low.spent < mid.spent)) {
  console.log(`DUMMY-RED: the token ladder is not monotone — ${major.spent} / ${low.spent} / ${mid.spent}`)
  failures++
}

console.log(failures === 0 ? "PRESETS-PROBE-OK" : `PRESETS-PROBE-FAIL ${failures}`)
process.exit(failures === 0 ? 0 : 1)
