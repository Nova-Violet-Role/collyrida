// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T8-2 PoW: cluster/pool/report through the PROVIDER shipped build.
// Run: bun demo/pow-fleet.mjs (from Caliber-Provider-SDK). Expect POW-FLEET-OK.
import { EndpointPool } from "../dist/src/caliber/pool.js"
import { Cluster } from "../dist/src/caliber/cluster.js"
import { snapshot } from "../dist/src/caliber/report.js"
import { renderPrometheus } from "../dist/src/caliber/metrics.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist/src/caliber/types.js"

const fail = (exp, expected, actual) => {
  console.error(`POW-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`POW-FLEET exp=${exp} ${detail}`)

// Pool: threshold exact, cooldown exact, last holds, preferred falls back.
{
  let clock = 0
  const pool = new EndpointPool(["a", "b", "c"], { failuresToDemote: 3, cooldownMs: 5000, now: () => clock })
  pool.reportLoss("a")
  pool.reportLoss("a")
  if (!new Set([pool.pick(), pool.pick()]).has("a")) fail("threshold-holds", "a picked", "out")
  pool.reportLoss("a")
  if (new Set([pool.pick(), pool.pick(), pool.pick()]).has("a")) fail("threshold-demotes", "a out", "in")
  clock = 4999
  if (pool.pick() === "a") fail("cooldown-holds", "a out", "in")
  clock = 5000
  if (!new Set(Array.from({ length: 10 }, () => pool.pick())).has("a")) fail("cooldown-returns", "a back", "out")
  note("pool-edges", "2 holds, 3 demotes, 4999 out, 5000 back")
}

// Pool: last healthy serves alone through 50 losses.
{
  const pool = new EndpointPool(["x", "y"], { failuresToDemote: 3, cooldownMs: 5000, now: () => 0 })
  pool.reportLoss("x")
  pool.reportLoss("x")
  pool.reportLoss("x")
  for (let i = 0; i < 50; i++) pool.reportLoss("y")
  const picks = new Set([pool.pick(), pool.pick(), pool.pick()])
  if (picks.size !== 1 || !picks.has("y")) fail("last-holds", "only y", [...picks].join(","))
  if (pool.pick("y") !== "y") fail("preferred", "y", "other")
  note("pool-last", "50 losses later y serves alone, preferred honored")
}

// Cluster split: skew exact, edges total.
{
  const skew = Cluster.split(60000, [100, 50, 12])
  const sum = skew.reduce((a, b) => a + b, 0)
  if (skew.join("/") !== "37037/18518/4444" || sum > 60000) fail("split", "37037/18518/4444", skew.join("/"))
  if (Cluster.split(60000, []).length !== 0) fail("split-empty", "[]", "other")
  if (Cluster.split(0, [1, 1]).join("/") !== "0/0") fail("split-zero", "0/0", "other")
  note("split", `skew=${skew.join("/")} sum=${sum} empty=[] zero=0/0`)
}

// Report: omission, never zeros; empty scrape minimal.
{
  const pool = new EndpointPool(["ep-a"], { now: () => 0 })
  const cluster = new Cluster({ ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 }, () => 0)
  const fresh = await snapshot({ pool, cluster })
  const empty = await snapshot({})
  if (fresh.endpoints.length !== 0) fail("omission", "0 rows", fresh.endpoints.length)
  if (empty.root.balance !== null && empty.root.balance !== undefined) fail("empty-root", "null", "other")
  const lines = renderPrometheus(empty).split("\n").length
  note("report", `fresh=0 rows emptyRoot=null scrapeLines=${lines}`)
}

console.log("POW-FLEET-OK exps=4")
