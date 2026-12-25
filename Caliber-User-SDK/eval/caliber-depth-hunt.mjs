// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Counterexample hunt for the class depth, in the target language.
//
// The Lean model is proved (`lake build CaliberDepth`, 18 253 jobs, receipt
// clean). What a proof cannot cover is the gap between the model and the port, so
// this hunt attacks the port directly: exhaustively over small domains, does
// `fairShare` ever serve more flows of a class than its depth allows, ever serve
// a flow it does not have, or ever lose the partition?
//
// The loose-file Lean path was blocked by seven editor Lean servers holding
// olean handles, so the hunt runs here rather than in `#eval`. Same question,
// asked of the code that ships.
//
// Run: bun eval/caliber-depth-hunt.mjs

import { fairShare, servedFlows, depthOf } from "../src/caliber/cake"
import { TIN_MAX_DEPTH, DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"

const cfg = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 120_000, burstAllowanceTokens: 40_000 }
const TINS = ["interactive", "bulk", "probe"]

const makeFlows = (counts, ageBase = 10_000) => {
  const flows = []
  for (const tin of TINS) {
    for (let i = 0; i < counts[tin]; i++) {
      flows.push({ id: `${tin}-${i}`, tin, ageMs: ageBase - i })
    }
  }
  return flows
}

const violations = {
  overDepth: [],
  overAvailable: [],
  partitionBroken: [],
  nonFinite: [],
  notOldest: [],
}

for (let i = 0; i < 9; i++) {
  for (let b = 0; b < 14; b++) {
    for (let p = 0; p < 19; p++) {
      const flows = makeFlows({ interactive: i, bulk: b, probe: p })
      const shares = fairShare(flows, cfg)

      for (const tin of TINS) {
        const servedHere = [...shares.keys()].filter((id) => id.startsWith(`${tin}-`))
        const present = flows.filter((f) => f.tin === tin).length
        if (servedHere.length > depthOf(tin)) violations.overDepth.push([tin, i, b, p, servedHere.length])
        if (servedHere.length > present) violations.overAvailable.push([tin, i, b, p, servedHere.length, present])
        // Oldest-first: if k are served they must be the first k by age.
        const served = servedFlows(flows).filter((f) => f.tin === tin).map((f) => f.id)
        const expected = flows.filter((f) => f.tin === tin).sort((x, y) => y.ageMs - x.ageMs).slice(0, served.length).map((f) => f.id)
        if (served.sort().join() !== expected.sort().join()) violations.notOldest.push([tin, i, b, p])
      }

      let total = 0
      for (const s of shares.values()) {
        total += s.sustainable
        if (!Number.isFinite(s.sustainable) || !Number.isFinite(s.burst)) violations.nonFinite.push([i, b, p])
      }
      if (total > cfg.sustainableTokensPerMin) violations.partitionBroken.push([i, b, p, total])
    }
  }
}

const counts = Object.fromEntries(Object.entries(violations).map(([k, v]) => [k, v.length]))
console.log(JSON.stringify(counts))

// Spot values, hand-checkable.
console.log(`serve bulk 8 of 12 -> ${servedFlows(makeFlows({ interactive: 0, bulk: 12, probe: 0 })).length}`)
console.log(`serve probe 19 of 19 -> ${servedFlows(makeFlows({ interactive: 0, bulk: 0, probe: 19 })).length}`)
console.log(`depth interactive default -> ${TIN_MAX_DEPTH.interactive}`)
console.log(`depth declared 3 -> ${depthOf("bulk", { bulk: 3 })}`)
console.log(`depth declared -5 -> ${depthOf("bulk", { bulk: -5 })}`)

const bad = Object.values(counts).reduce((a, b) => a + b, 0)
if (bad > 0) {
  for (const [name, list] of Object.entries(violations)) {
    if (list.length > 0) console.log(`DEPTH-HUNT-FAILED ${name}: ${JSON.stringify(list.slice(0, 3))}`)
  }
  process.exit(1)
}
console.log("DEPTH-HUNT-OK")
