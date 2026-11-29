import { readFileSync } from "node:fs"
import { Governor } from "D:/OPENCODE-SRC/collyrida/Caliber-User-SDK/dist-collyrida/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "D:/OPENCODE-SRC/collyrida/Caliber-User-SDK/dist-collyrida/types.js"

const profile = JSON.parse(
  readFileSync("D:/OPENCODE-SRC/collyrida/profiles/caliber-user-sdk.profile.json", "utf8"),
)

// Cost is tokens that leave, not milliseconds waited.
//
// The first version of this probe measured total delay and found the ladder
// inverted: tier 1 waited less than tier 3. That was the probe's error. A send
// that deferWhenCapped drops is never made, so it costs nothing and delays
// nothing — which is exactly why the cheapest tier is the cheapest. This version
// counts the sends actually made and the tokens they carry.

const COST_PER_REQUEST = 604
const TURNS = 200

let clock = 0
const runPreset = (preset) => {
  const config = { ...DEFAULT_CALIBER_CONFIG, ...(preset.config ?? {}) }
  clock = 0
  const governor = new Governor(config, () => clock, preset.envelope)
  let sent = 0
  let dropped = 0
  let delayedMs = 0
  for (let i = 0; i < TURNS; i++) {
    clock += 300
    governor.observe("scope", 120 + (i % 4) * 30)
    const r = governor.pace("scope", preset.tin, COST_PER_REQUEST, preset.flow ?? "f")
    if (r.deferred) dropped++
    else {
      sent++
      delayedMs += r.cappedMs
    }
  }
  return { name: preset.name, tier: preset.tier, sent, dropped, tokens: sent * COST_PER_REQUEST, delayedMs }
}

const rows = profile.presets.map(runPreset).sort((a, b) => a.tier - b.tier)
let failures = 0

console.log("tier  preset               sent  dropped   tokens  delay_ms")
for (const r of rows) {
  console.log(
    `${String(r.tier).padStart(4)}  ${r.name.padEnd(20)} ${String(r.sent).padStart(5)} ${String(r.dropped).padStart(8)} ${String(r.tokens).padStart(8)} ${String(r.delayedMs).padStart(9)}`,
  )
}

const byName = new Map(rows.map((r) => [r.name, r]))

// The baseline sends everything: nothing is declared, nothing is dropped.
const normal = byName.get("normal-cost")
if (!normal || normal.dropped !== 0) {
  console.log(`DUMMY-RED: normal-cost dropped ${normal?.dropped} sends, but it declares no deferral`)
  failures++
}
if (!normal || normal.sent !== TURNS) {
  console.log(`DUMMY-RED: normal-cost sent ${normal?.sent} of ${TURNS}, but nothing constrains it`)
  failures++
}

// The ladder must be monotone in tokens: a lower tier sends less.
const major = byName.get("major-low-cost")
const low = byName.get("low-cost")
const mid = byName.get("mid-cost")
if (major && low && mid) {
  if (!(major.tokens <= low.tokens)) {
    console.log(`DUMMY-RED: tier 1 spent ${major.tokens} tokens, more than tier 2's ${low.tokens}`)
    failures++
  }
  if (!(low.tokens <= mid.tokens)) {
    console.log(`DUMMY-RED: tier 2 spent ${low.tokens} tokens, more than tier 3's ${mid.tokens}`)
    failures++
  }
  if (!(mid.tokens <= normal.tokens)) {
    console.log(`DUMMY-RED: tier 3 spent ${mid.tokens} tokens, more than the baseline's ${normal.tokens}`)
    failures++
  }
}

// The cheapest tier must actually drop sends, which is what makes it cheapest.
if (major && major.dropped === 0) {
  console.log("DUMMY-RED: major-low-cost dropped nothing, so its deferral did nothing")
  failures++
}

console.log("")
console.log(failures === 0 ? "PRESETS-PROBE-OK" : `PRESETS-PROBE-FAIL ${failures}`)
process.exit(failures === 0 ? 0 : 1)
