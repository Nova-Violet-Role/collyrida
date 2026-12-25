// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Counterexample hunt for route, in the target language.
//
// The Lean model is proved (`lake build CaliberRoute`, 18 253 jobs). What a proof
// cannot cover is the gap between the model and the port, so this hunt attacks
// the port: over every preference and every demotion pattern on a small fleet,
// does `pick` ever return an endpoint outside the pool, ever honour a preference
// for a demoted endpoint, or ever return nothing when the pool is non-empty?
//
// Run: bun eval/caliber-route-hunt.mjs

import { EndpointPool } from "../src/caliber/pool"

const FLEET = ["eu-1", "eu-2", "us-1"]
const PREFS = [undefined, "eu-1", "eu-2", "us-1", "nowhere", ""]

const violations = {
  outsidePool: [],
  honouredDemoted: [],
  emptyFromNonEmpty: [],
  honouredAbsent: [],
}

// Every subset of the fleet as the demoted set: 2^3 = 8 patterns.
for (let mask = 0; mask < 1 << FLEET.length; mask++) {
  const demoted = FLEET.filter((_, i) => (mask & (1 << i)) !== 0)
  for (const pref of PREFS) {
    const p = new EndpointPool(FLEET, { failuresToDemote: 1, cooldownMs: 60_000, now: () => 0 })
    for (const d of demoted) p.reportLoss(d)
    const picked = p.pick(pref)
    const state = p.state()

    if (picked === undefined) {
      violations.emptyFromNonEmpty.push([demoted, pref])
      continue
    }
    if (!FLEET.includes(picked)) violations.outsidePool.push([demoted, pref, picked])
    // A preference must not be honoured for an endpoint currently out of service.
    if (pref !== undefined && pref === picked && state.demoted.includes(pref)) {
      violations.honouredDemoted.push([demoted, pref])
    }
    // A preference the pool does not hold must never be returned.
    if (pref !== undefined && !FLEET.includes(pref) && picked === pref) {
      violations.honouredAbsent.push([demoted, pref])
    }
  }
}

// The empty pool is its own case: it must yield nothing, preference or not.
for (const pref of PREFS) {
  const empty = new EndpointPool([], { now: () => 0 })
  if (empty.pick(pref) !== undefined) violations.outsidePool.push([[], pref, "returned-something"])
}

const counts = Object.fromEntries(Object.entries(violations).map(([k, v]) => [k, v.length]))
console.log(JSON.stringify(counts))

// Spot values, hand-checkable.
const a = new EndpointPool(FLEET, { failuresToDemote: 1, cooldownMs: 60_000, now: () => 0 })
console.log(`no pref -> ${a.pick()}`)
console.log(`pref us-1 -> ${a.pick("us-1")}`)
a.reportLoss("us-1")
console.log(`pref us-1 after demote -> ${a.pick("us-1")}`)
console.log(`pref nowhere -> ${a.pick("nowhere")}`)
console.log(`empty pool -> ${new EndpointPool([], { now: () => 0 }).pick("eu-1")}`)

const bad = Object.values(counts).reduce((x, y) => x + y, 0)
if (bad > 0) {
  for (const [name, list] of Object.entries(violations)) {
    if (list.length > 0) console.log(`ROUTE-HUNT-FAILED ${name}: ${JSON.stringify(list.slice(0, 3))}`)
  }
  process.exit(1)
}
console.log("ROUTE-HUNT-OK")
