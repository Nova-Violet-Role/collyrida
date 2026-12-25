// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T8-2 PoW: Yeah/CoDel/Welford/CAKE through the PROVIDER shipped build.
// Run: bun demo/pow-laws.mjs (from Caliber-Provider-SDK). Expect POW-LAWS-OK.
import { YeahLaw } from "../dist/src/caliber/yeah.js"
import { YEAH } from "../dist/src/caliber/types.js"
import { CoDel } from "../dist/src/caliber/codel.js"
import { Welford } from "../dist/src/caliber/welford.js"
import { fairShare, weightOf } from "../dist/src/caliber/cake.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist/src/caliber/types.js"

const fail = (exp, expected, actual) => {
  console.error(`POW-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`POW-LAWS exp=${exp} ${detail}`)

// Yeah: clean run maxes the window, loss collapses it, bounds hold.
{
  const law = new YeahLaw()
  for (let i = 0; i < 40; i++) law.onSample(120)
  const clean = law.cwnd
  law.onLoss("rate-limit")
  const after = law.cwnd
  if (clean !== 16 || !(after < clean) || after < YEAH.MIN_WINDOW) {
    fail("yeah", "16 then < 16 in range", `${clean} then ${after}`)
  }
  note("yeah", `clean=16 afterLoss=${after} mode=${law.mode}`)
}

// CoDel: clean idles, queue paces, poison refused.
{
  const clean = new CoDel(2000, 3)
  for (let i = 0; i < 20; i++) clean.observe(120)
  const busy = new CoDel(2000, 3)
  for (let i = 0; i < 20; i++) busy.observe(120 + i * 150)
  const poison = new CoDel(2000, 3)
  for (let i = 0; i < 10; i++) poison.observe(120)
  poison.observe(NaN)
  poison.observe(-50)
  const c = clean.paceDelayMs(120)
  const b = busy.paceDelayMs(3000)
  const p = poison.paceDelayMs(120)
  if (c !== 0 || !(b > 0) || p !== c) fail("codel", "0/positive/unchanged", `${c}/${b}/${p}`)
  note("codel", `clean=${c}ms busy=${b}ms poison-unchanged`)
}

// Welford: exact mean/variance on 1..100, clean reset.
{
  const w = new Welford()
  for (let i = 1; i <= 100; i++) w.add(i)
  if (Math.abs(w.mean - 50.5) > 1e-9 || Math.abs(w.variance - (100 * 101) / 12) > 1e-6) {
    fail("welford", "50.5/841.67", `${w.mean}/${w.variance}`)
  }
  w.reset()
  if (w.count !== 0) fail("welford-reset", 0, w.count)
  note("welford", "mean=50.5 var=841.67 reset=clean")
}

// CAKE: exact shares, total edges.
{
  const cfg = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 }
  const flows = [
    { id: "a", tin: "interactive" },
    { id: "b", tin: "bulk" },
    { id: "c", tin: "probe" },
  ]
  const shares = fairShare(flows, cfg)
  const got = flows.map((f) => shares.get(f.id)?.sustainable ?? -1)
  if (got.join("/") !== "37037/18518/4444") fail("cake", "37037/18518/4444", got.join("/"))
  if (fairShare([], cfg).size !== 0) fail("cake-empty", "empty", "other")
  note("cake", `shares=${got.join("/")} sum=59999 empty=0`)
}

console.log("POW-LAWS-OK exps=4")
