// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Counterexample hunt for deferral, in the target language.
//
// The Lean model is proved (`lake build CaliberDefer`, 18 251 jobs). What a proof
// cannot cover is the gap between the model and the port, so this hunt attacks
// the port: over a grid of patience, cost and deferral settings, does `pace` ever
// defer a send that would have fit inside patience, ever lengthen a send, or ever
// disagree with `paceDelayMs` about the cap?
//
// Run: bun eval/caliber-defer-hunt.mjs

import { Governor } from "../src/caliber/governor"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"

const deep = { ...DEFAULT_CALIBER_CONFIG, burstAllowanceTokens: 0 }

const violations = {
  deferredButFits: [],
  lengthened: [],
  capDisagrees: [],
  deferredHasDelay: [],
  notDeferredButCapped: [],
}

const PATIENCES = [0, 1, 50, 250, 1000, 5000, 10000]
const COSTS = [0, 1, 10, 100, 1000, 10_000, 1_000_000]

for (const patienceMs of PATIENCES) {
  for (const cost of COSTS) {
    const plain = new Governor(deep, () => 0, { patienceMs })
    const deferring = new Governor(deep, () => 0, { patienceMs, deferWhenCapped: true })

    const a = plain.pace("s", "bulk", cost, "f")
    const b = deferring.pace("s", "bulk", cost, "f")

    // A deferred send must be one whose capped delay actually reached the cap.
    if (b.deferred && b.cappedMs !== patienceMs) violations.deferredButFits.push([patienceMs, cost, b.cappedMs])
    // Deferral may only shorten.
    if (b.delayMs > a.delayMs) violations.lengthened.push([patienceMs, cost, a.delayMs, b.delayMs])
    // A deferred send waits nothing.
    if (b.deferred && b.delayMs !== 0) violations.deferredHasDelay.push([patienceMs, cost, b.delayMs])
    // Not deferred and capped to patience is the normal, unchanged case.
    if (!b.deferred && b.cappedMs === patienceMs && a.cappedMs !== patienceMs) {
      violations.notDeferredButCapped.push([patienceMs, cost])
    }
    // paceDelayMs must keep reporting the cap, deferral or not.
    if (b.cappedMs !== a.cappedMs) violations.capDisagrees.push([patienceMs, cost, a.cappedMs, b.cappedMs])
  }
}

const counts = Object.fromEntries(Object.entries(violations).map(([k, v]) => [k, v.length]))
console.log(JSON.stringify(counts))

// Spot values, hand-checkable.
const d = new Governor(deep, () => 0, { patienceMs: 250, deferWhenCapped: true })
console.log(`defer 1M on empty bucket -> ${JSON.stringify(d.pace("s", "bulk", 1_000_000, "f"))}`)
const n = new Governor(deep, () => 0, { patienceMs: 250 })
console.log(`no-defer 1M on empty bucket -> ${JSON.stringify(n.pace("s", "bulk", 1_000_000, "f"))}`)
const small = new Governor(deep, () => 0, { patienceMs: 250, deferWhenCapped: true })
console.log(`defer cost 0 -> ${JSON.stringify(small.pace("s", "bulk", 0, "f"))}`)

const bad = Object.values(counts).reduce((x, y) => x + y, 0)
if (bad > 0) {
  for (const [name, list] of Object.entries(violations)) {
    if (list.length > 0) console.log(`DEFER-HUNT-FAILED ${name}: ${JSON.stringify(list.slice(0, 3))}`)
  }
  process.exit(1)
}
console.log("DEFER-HUNT-OK")
