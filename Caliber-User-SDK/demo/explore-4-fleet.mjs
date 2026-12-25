// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore X-4: pool threshold/cooldown/churn, split edges, report omission,
// preferred pick — against the shipped build.
// Run: bun demo/explore-4-fleet.mjs. Expect EXPLORE-4-OK.
import { EndpointPool } from "../dist-collyrida/pool.js"
import { Cluster } from "../dist-collyrida/cluster.js"
import { snapshot } from "../dist-collyrida/report.js"
import { renderPrometheus } from "../dist-collyrida/metrics.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist-collyrida/types.js"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-4 exp=${exp} ${detail}`)

// E1 threshold edge: 2 losses hold, the 3rd demotes.
{
  let clock = 0
  const pool = new EndpointPool(["a", "b", "c"], { failuresToDemote: 3, cooldownMs: 5000, now: () => clock })
  pool.reportLoss("a")
  pool.reportLoss("a")
  const before = new Set(Array.from({ length: 6 }, () => pool.pick()))
  if (!before.has("a")) fail("pool-threshold-holds", "a still picked after 2", [...before].join(","))
  pool.reportLoss("a")
  const after = new Set(Array.from({ length: 6 }, () => pool.pick()))
  if (after.has("a")) fail("pool-threshold-demotes", "a out after 3", [...after].join(","))
  note("pool-threshold", `after2=[${[...before].join(",")}] after3=[${[...after].join(",")}]`)
}

// E2 cooldown edge: out at 4999 ms, back at 5000 ms.
{
  let clock = 0
  const pool = new EndpointPool(["a", "b"], { failuresToDemote: 3, cooldownMs: 5000, now: () => clock })
  pool.reportLoss("a")
  pool.reportLoss("a")
  pool.reportLoss("a")
  clock = 4999
  const during = new Set(Array.from({ length: 6 }, () => pool.pick()))
  if (during.has("a")) fail("pool-cooldown-holds", "a out at 4999", [...during].join(","))
  clock = 5000
  const returns = new Set(Array.from({ length: 10 }, () => pool.pick()))
  if (!returns.has("a")) fail("pool-cooldown-returns", "a back at 5000", [...returns].join(","))
  note("pool-cooldown", `at4999=[${[...during].join(",")}] at5000=[${[...returns].join(",")}]`)
}

// E3 last-healthy churn: the last endpoint never leaves, however lossy.
{
  let clock = 0
  const pool = new EndpointPool(["x", "y"], { failuresToDemote: 3, cooldownMs: 5000, now: () => clock })
  pool.reportLoss("x")
  pool.reportLoss("x")
  pool.reportLoss("x")
  // Frozen clock: x must stay demoted, or its cooldown expires mid-churn and
  // the sticky first-healthy pick returns x (measured RED on the first draft).
  for (let i = 0; i < 50; i++) {
    pool.reportLoss("y")
  }
  const picks = new Set(Array.from({ length: 6 }, () => pool.pick()))
  if (picks.size !== 1 || !picks.has("y")) fail("pool-last-holds", "only y", [...picks].join(","))
  note("pool-last", "50 losses later, y still serves alone")
}

// E4 empty pool + unknown ids: totality.
{
  const pool = new EndpointPool([])
  const pick = pool.pick()
  let lossThrew = null
  let successThrew = null
  try {
    pool.reportLoss("ghost")
  } catch (error) {
    lossThrew = String(error?.message ?? error).slice(0, 60)
  }
  try {
    pool.reportSuccess("ghost")
  } catch (error) {
    successThrew = String(error?.message ?? error).slice(0, 60)
  }
  note("pool-empty", `pick=${pick} lossOnGhost=${lossThrew ?? "no-throw"} successOnGhost=${successThrew ?? "no-throw"}`)
}

// E5 split edges: skew, empty, zero budget, single.
{
  const skew = Cluster.split(60000, [100, 50, 12])
  const sum = skew.reduce((a, b) => a + b, 0)
  if (sum > 60000 || !skew.every(Number.isFinite)) fail("split-skew", "sum <= 60000 finite", skew.join("/"))
  const empty = Cluster.split(60000, [])
  const zero = Cluster.split(0, [1, 1])
  const single = Cluster.split(60000, [1])
  note("split", `skew=${skew.join("/")} sum=${sum} empty=[${empty.join("/")}] zero=[${zero.join("/")}] single=[${single.join("/")}]`)
}

// E6 report omission: untouched layers are absent/null, never zero.
{
  let clock = 0
  const pool = new EndpointPool(["ep-a", "ep-b"], { now: () => clock })
  const cluster = new Cluster({ ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 }, () => clock)
  const fresh = await snapshot({ pool, cluster })
  const empty = await snapshot({})
  const freshEndpoints = fresh.endpoints.length
  const emptyLines = renderPrometheus(empty).split("\n").length
  // Omission, not zeros: a fresh endpoint contributes no row.
  if (freshEndpoints !== 0) fail("report-omission", "0 endpoint rows fresh", freshEndpoints)
  if (empty.root.balance !== null && empty.root.balance !== undefined) {
    fail("report-empty-root", "null root", JSON.stringify(empty.root).slice(0, 80))
  }
  note("report", `freshEndpoints=${freshEndpoints} emptyRoot=null emptyScrapeLines=${emptyLines}`)
}

// E7 preferred pick: honored healthy, falls back demoted.
{
  let clock = 0
  const pool = new EndpointPool(["a", "b"], { failuresToDemote: 2, cooldownMs: 5000, now: () => clock })
  if (pool.pick("b") !== "b") fail("pool-preferred", "b", pool.pick("b"))
  pool.reportLoss("b")
  pool.reportLoss("b")
  const fallback = pool.pick("b")
  if (fallback === "b") fail("pool-preferred-fallback", "not b", fallback)
  note("pool-preferred", `healthy=b demoted=${fallback}`)
}

console.log("EXPLORE-4-OK exps=7")
