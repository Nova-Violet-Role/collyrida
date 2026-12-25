// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// The stride scheduler, met as a consumer meets it.
//
// The unit suite proves the re-base and the declared weights. This probe answers
// the different question: does a caller who imports the scheduler from the
// package get a FAIR order — no class bursting after an idle spell — and does a
// declared weight change the order rather than being ignored?
//
// Run: bun eval/caliber-stride-probe.mjs

import { StrideScheduler } from "../src/caliber/cake"

const TINS = ["interactive", "bulk", "probe"]

const run = (scheduler, counts, rounds) => {
  const order = []
  const live = { ...counts }
  for (let i = 0; i < rounds; i++) {
    const picked = scheduler.next(TINS.map((tin) => ({ tin, count: live[tin] ?? 0 })))
    if (picked === null) break
    order.push(picked)
    live[picked] -= 1
  }
  return order
}

const tally = (order) => {
  const t = { interactive: 0, bulk: 0, probe: 0 }
  for (const x of order) t[x] += 1
  return t
}

// Arm 1: two classes alternate while the third is idle, then the third returns.
const idleThenBack = new StrideScheduler()
run(idleThenBack, { interactive: 100, bulk: 100, probe: 0 }, 20)
const returning = run(idleThenBack, { interactive: 100, bulk: 100, probe: 100 }, 9)
const probeInFirstThree = returning.slice(0, 3).filter((t) => t === "probe").length

// Arm 2: default weights over a long run.
const defaults = tally(run(new StrideScheduler(), { interactive: 1000, bulk: 1000, probe: 1000 }, 90))

// Arm 3: probe declared heavy.
const heavyProbe = tally(
  run(new StrideScheduler(1_000_000, { interactive: 100, bulk: 50, probe: 300 }), {
    interactive: 1000,
    bulk: 1000,
    probe: 1000,
  }, 90),
)

console.log(`returning-probe in first three turns: ${probeInFirstThree}`)
console.log(`default weights: interactive=${defaults.interactive} bulk=${defaults.bulk} probe=${defaults.probe}`)
console.log(`probe declared heavy: interactive=${heavyProbe.interactive} bulk=${heavyProbe.bulk} probe=${heavyProbe.probe}`)

const problems = []
if (probeInFirstThree > 1) problems.push(`a returning class burst: ${probeInFirstThree} turns in the first three`)
if (!(defaults.interactive > defaults.bulk && defaults.bulk > defaults.probe)) {
  problems.push(`default weights did not order the classes: ${JSON.stringify(defaults)}`)
}
if (!(heavyProbe.probe > defaults.probe)) {
  problems.push(`a declared heavy probe was not served more: ${heavyProbe.probe} vs ${defaults.probe}`)
}

if (problems.length > 0) {
  for (const p of problems) console.log(`STRIDE-PROBE-FAILED ${p}`)
  process.exit(1)
}
console.log("STRIDE-PROBE-OK")
