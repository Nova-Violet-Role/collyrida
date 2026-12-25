// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { readFileSync } from "node:fs"
import { Governor } from "D:/OPENCODE-SRC/collyrida/Caliber-User-SDK/dist-collyrida/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "D:/OPENCODE-SRC/collyrida/Caliber-User-SDK/dist-collyrida/types.js"

// Each family moves its own axis, measured on the real engine.
//
// Twelve presets, four per family. This probe drives every one through the same
// Governor and reports the quantity that family is supposed to move:
//
//   control (speed)      how long a send waits        → max delay, sends dropped
//   money (flow)         how much leaves              → tokens spent
//   congestion (shape)   how far the window opens     → peak cwnd
//
// A ladder that does not move its own axis is decoration. Each is asserted.

const PROFILE = "D:/OPENCODE-SRC/collyrida/profiles/caliber-user-sdk.profile.json"
const presets = JSON.parse(readFileSync(PROFILE, "utf8")).presets

const TURN_TOKENS = 604
const CONTEXT_TOKENS = 12000
const PROVIDER_CEILING = 60000
const WINDOW_MS = 60000
const TURNS = 120
const SPACING_MS = 50
const BASE_RTT = 120

let clock = 0

const run = (preset) => {
  const config = { ...DEFAULT_CALIBER_CONFIG, ...(preset.config ?? {}) }
  clock = 0
  const governor = new Governor(config, () => clock, preset.envelope)
  const arrivals = []
  const inWindow = (t) => arrivals.filter(([at]) => t - at < WINDOW_MS).reduce((n, [, tok]) => n + tok, 0)

  let sent = 0, dropped = 0, refused = 0, spent = 0, maxDelay = 0, peakCwnd = 0

  for (let i = 0; i < TURNS; i++) {
    clock += SPACING_MS
    const r = governor.pace("scope", preset.tin, TURN_TOKENS, preset.flow ?? "f")
    clock += r.delayMs
    maxDelay = Math.max(maxDelay, r.delayMs)

    if (r.deferred) { dropped++; governor.observe("scope", BASE_RTT); continue }

    const arriving = inWindow(clock) + TURN_TOKENS
    if (arriving > PROVIDER_CEILING) {
      refused++; spent += CONTEXT_TOKENS + TURN_TOKENS
      arrivals.push([clock, CONTEXT_TOKENS + TURN_TOKENS])
      governor.onLoss("scope", "rate-limit")
      governor.observe("scope", BASE_RTT * 4)
    } else {
      sent++; spent += TURN_TOKENS
      arrivals.push([clock, TURN_TOKENS])
      governor.observe("scope", BASE_RTT)
    }
    peakCwnd = Math.max(peakCwnd, governor.stats("scope")?.cwnd ?? 0)
  }

  return { ...preset, sent, dropped, refused, spent, maxDelay, peakCwnd }
}

const rows = presets.map(run)
const fam = (f) => rows.filter((r) => r.family === f).sort((a, b) => a.rank - b.rank)
let failures = 0
const check = (ok, msg) => { if (!ok) { console.log(`DUMMY-RED: ${msg}`); failures++ } }

for (const f of ["control", "money", "congestion"]) {
  console.log(`\n${f.toUpperCase()}`)
  console.log("rank  preset               maxDelay  dropped  refused     spent  peakCwnd")
  for (const r of fam(f)) {
    console.log(
      `${String(r.rank).padStart(4)}  ${r.name.padEnd(20)} ${String(r.maxDelay).padStart(8)} ${String(r.dropped).padStart(8)} ${String(r.refused).padStart(8)} ${String(r.spent).padStart(9)} ${String(r.peakCwnd).padStart(9)}`,
    )
  }
}

// ---- control: the wait rises with the rank -------------------------------
{
  const [immediate, brisk, steady, patient] = fam("control")
  check(immediate.maxDelay === 0, `speed-immediate waited ${immediate.maxDelay} ms, but it is exempt`)
  check(brisk.maxDelay <= 500, `speed-brisk waited ${brisk.maxDelay} ms, above its 500 ms patience`)
  check(steady.maxDelay <= 3000, `speed-steady waited ${steady.maxDelay} ms, above its 3000 ms patience`)
  check(patient.maxDelay <= 10000, `speed-patient waited ${patient.maxDelay} ms, above the hard cap`)
  check(patient.maxDelay > steady.maxDelay, `speed-patient waited ${patient.maxDelay} ms, not more than speed-steady's ${steady.maxDelay}`)
  check(brisk.dropped > 0, "speed-brisk dropped nothing, so its deferral did nothing")
  check(steady.dropped === 0, `speed-steady dropped ${steady.dropped}, but it declares no deferral`)
}

// ---- money: the spend falls as the tier gets cheaper ----------------------
{
  const m = fam("money")
  check(m[0].spent < m[1].spent, `cost-major-low spent ${m[0].spent}, not less than cost-low's ${m[1].spent}`)
  check(m[1].spent < m[2].spent, `cost-low spent ${m[1].spent}, not less than cost-mid's ${m[2].spent}`)
  check(m[2].spent <= m[3].spent, `cost-mid spent ${m[2].spent}, more than cost-normal's ${m[3].spent}`)
}

// ---- congestion: the window ceiling is the ceiling -----------------------
{
  const c = fam("congestion")
  check(c[0].peakCwnd <= 2, `shape-tight reached cwnd ${c[0].peakCwnd}, above its ceiling of 2`)
  check(c[1].peakCwnd <= 4, `shape-narrow reached cwnd ${c[1].peakCwnd}, above its ceiling of 4`)
  check(c[2].peakCwnd <= 8, `shape-balanced reached cwnd ${c[2].peakCwnd}, above its ceiling of 8`)
  check(c[3].peakCwnd <= 16, `shape-full reached cwnd ${c[3].peakCwnd}, above the reference ceiling of 16`)
  check(c[0].peakCwnd < c[1].peakCwnd, `shape-tight reached ${c[0].peakCwnd}, not below shape-narrow's ${c[1].peakCwnd}`)
  check(c[1].peakCwnd < c[2].peakCwnd, `shape-narrow reached ${c[1].peakCwnd}, not below shape-balanced's ${c[2].peakCwnd}`)
}

console.log("")
console.log(failures === 0 ? "PRESETS-PROBE-OK" : `PRESETS-PROBE-FAIL ${failures}`)
process.exit(failures === 0 ? 0 : 1)
