// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore X-1: the congestion laws through planted scripts, against the
// shipped build. Reports observed behavior; asserts only the bounds that
// must hold everywhere (window in range, paces finite, shares suming).
// Run: bun demo/explore-1-laws.mjs. Expect EXPLORE-1-OK.
import { YeahLaw } from "../dist-collyrida/yeah.js"
import { YEAH } from "../dist-collyrida/types.js"
import { CoDel } from "../dist-collyrida/codel.js"
import { Welford } from "../dist-collyrida/welford.js"
import { fairShare, weightOf } from "../dist-collyrida/cake.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist-collyrida/types.js"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-1 exp=${exp} ${detail}`)

// E1 Yeah: modes across a clean run, a queue, and a loss.
{
  const law = new YeahLaw()
  const modes = new Set([law.mode])
  let min = law.cwnd
  let max = law.cwnd
  for (let i = 0; i < 40; i++) {
    law.onSample(120)
    modes.add(law.mode)
    min = Math.min(min, law.cwnd)
    max = Math.max(max, law.cwnd)
  }
  const cleanCwnd = law.cwnd
  for (let i = 0; i < 40; i++) {
    law.onSample(120 + i * 60)
    modes.add(law.mode)
    min = Math.min(min, law.cwnd)
    max = Math.max(max, law.cwnd)
  }
  law.onLoss("rate-limit")
  modes.add(law.mode)
  const afterLoss = law.cwnd
  if (min < YEAH.MIN_WINDOW || max > YEAH.MAX_WINDOW) fail("yeah-bounds", `${YEAH.MIN_WINDOW}..${YEAH.MAX_WINDOW}`, `${min}..${max}`)
  if (afterLoss >= cleanCwnd) fail("yeah-loss-shrinks", `< ${cleanCwnd}`, afterLoss)
  note("yeah", `modes=[${[...modes].join(",")}] clean=${cleanCwnd} afterLoss=${afterLoss} range=${min}..${max}`)
}

// E2 CoDel: clean link idles, queueing link paces, poison refused.
{
  const clean = new CoDel(2000, 3)
  for (let i = 0; i < 20; i++) clean.observe(120)
  const cleanPace = clean.paceDelayMs(120)
  const busy = new CoDel(2000, 3)
  for (let i = 0; i < 20; i++) busy.observe(120 + i * 150)
  const busyPace = busy.paceDelayMs(3000)
  const poison = new CoDel(2000, 3)
  for (let i = 0; i < 10; i++) poison.observe(120)
  poison.observe(NaN)
  poison.observe(-50)
  poison.observe(0)
  poison.observe(Infinity)
  const poisonPace = poison.paceDelayMs(120)
  if (![cleanPace, busyPace, poisonPace].every(Number.isFinite)) fail("codel-finite", "all finite", `${cleanPace}/${busyPace}/${poisonPace}`)
  if (!(busyPace > cleanPace)) fail("codel-queue-paces", `busy ${busyPace} > clean ${cleanPace}`, "inverted")
  if (poisonPace !== cleanPace) fail("codel-poison", `pace ${cleanPace} unchanged`, poisonPace)
  // The old defect's shape, for the record: 32 sigmas barely pace.
  const wide = new CoDel(2000, 32)
  for (let i = 0; i < 20; i++) wide.observe(120 + i * 150)
  const widePace = wide.paceDelayMs(3000)
  note("codel", `clean=${cleanPace}ms busy=${busyPace}ms poison-unchanged wide32=${widePace}ms`)
}

// E3 CAKE: shares follow weights; edges recorded.
{
  const cfg = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 }
  const flows = [
    { id: "a", tin: "interactive" },
    { id: "b", tin: "bulk" },
    { id: "c", tin: "probe" },
  ]
  const shares = fairShare(flows, cfg)
  const got = flows.map((f) => shares.get(f.id)?.sustainable ?? -1)
  const weights = flows.map((f) => weightOf(f.tin))
  const total = weights.reduce((a, b) => a + b, 0)
  const want = weights.map((w) => Math.floor((60000 * w) / total))
  if (got.some((g, i) => Math.abs(g - want[i]) > 1)) fail("cake-shares", want.join("/"), got.join("/"))
  const sum = got.reduce((a, b) => a + b, 0)
  if (sum > 60000) fail("cake-sum", "<= 60000", sum)
  const empty = fairShare([], cfg)
  if (empty.size !== 0) fail("cake-empty", "empty map", `size ${empty.size}`)
  const zeroPool = fairShare(flows, { ...cfg, sustainableTokensPerMin: 0 })
  const zeroGot = flows.map((f) => zeroPool.get(f.id)?.sustainable ?? -1)
  note("cake", `weights=${weights.join("/")} shares=${got.join("/")} sum=${sum} empty=0 zeroPool=${zeroGot.join("/")}`)
}

// E4 Welford: known stream, known answers; outlier bounded; reset clean.
{
  const w = new Welford()
  for (let i = 1; i <= 100; i++) w.add(i)
  if (Math.abs(w.mean - 50.5) > 1e-9) fail("welford-mean", 50.5, w.mean)
  if (Math.abs(w.variance - (100 * 101) / 12) > 1e-6) fail("welford-var", (100 * 101) / 12, w.variance)
  const single = new Welford()
  single.add(42)
  if (single.variance !== 0) fail("welford-single", 0, single.variance)
  const noisy = new Welford()
  for (let i = 0; i < 50; i++) noisy.add(100)
  const before = noisy.mean
  noisy.add(10000)
  const moved = Math.abs(noisy.mean - before)
  w.reset()
  if (w.count !== 0 || w.mean !== 0 || w.variance !== 0) fail("welford-reset", "zeros", `${w.count}/${w.mean}/${w.variance}`)
  note("welford", `mean=50.5 var=841.67 single=0 outlier-moves-mean-by=${moved.toFixed(1)} reset=clean`)
}

// E5 cross: the derived target on a clean link vs a noisy one.
{
  const clean = new CoDel(2000, 3)
  for (let i = 0; i < 30; i++) clean.observe(120)
  const noisy = new CoDel(2000, 3)
  for (let i = 0; i < 30; i++) noisy.observe(100 + (i % 2 === 0 ? 400 : 0))
  // Read the derived target through behavior: the RTT at which pacing starts.
  const findsPace = (c) => {
    for (let rtt = 50; rtt <= 3000; rtt += 50) {
      if (c.paceDelayMs(rtt) > 0) return rtt
    }
    return Infinity
  }
  note("codel-target", `clean-starts-pacing-at=${findsPace(clean)}ms noisy-starts-pacing-at=${findsPace(noisy)}ms`)
}

console.log("EXPLORE-1-OK exps=5")
