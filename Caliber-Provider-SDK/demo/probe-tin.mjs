// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T8-0 step zero: the tin faculty, resolved by tree search and pinned.
// interactive = foreground (weight 100, depth 4, pace-exemptible, the
// provider factories' default); bulk = background (50, 8, always paced, the
// seam/loop default); probe = measurement (12, 16, many thin flows).
// Beyond-depth flows are SHED, oldest served first.
// Run: bun demo/probe-tin.mjs (from Caliber-Provider-SDK). Expect TIN-OK.
import { readFileSync } from "node:fs"
import { TIN_WEIGHT, TIN_MAX_DEPTH, DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"
import { weightOf, depthOf, servedFlows } from "../src/caliber/cake.ts"

const fail = (exp, expected, actual) => {
  console.error(`TIN-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`TIN exp=${exp} ${detail}`)

// The three classes with their weights and depths.
if (TIN_WEIGHT.interactive !== 100 || TIN_WEIGHT.bulk !== 50 || TIN_WEIGHT.probe !== 12) {
  fail("weights", "100/50/12", `${TIN_WEIGHT.interactive}/${TIN_WEIGHT.bulk}/${TIN_WEIGHT.probe}`)
}
if (TIN_MAX_DEPTH.interactive !== 4 || TIN_MAX_DEPTH.bulk !== 8 || TIN_MAX_DEPTH.probe !== 16) {
  fail("depths", "4/8/16", `${TIN_MAX_DEPTH.interactive}/${TIN_MAX_DEPTH.bulk}/${TIN_MAX_DEPTH.probe}`)
}
if (weightOf("interactive") !== 100 || depthOf("probe") !== 16) fail("fns", "100/16", "other")
note("classes", "interactive=100/4 bulk=50/8 probe=12/16")

// The shed rule: 5 interactive flows, 4 served, oldest first.
{
  const flows = [1, 2, 3, 4, 5].map((ageMs) => ({ id: `i${ageMs}`, tin: "interactive", ageMs }))
  const served = servedFlows(flows)
  if (served.length !== 4) fail("shed-count", 4, served.length)
  if (served.map((f) => f.id).join(",") !== "i5,i4,i3,i2") {
    fail("shed-oldest", "i5,i4,i3,i2", served.map((f) => f.id).join(","))
  }
  note("shed", "5 flows → 4 served, oldest first, youngest shed")
}

// The exemption flag defaults ON: foreground traffic is pace-free out of the
// box, and opting interactive INTO pacing is the deliberate act.
if (DEFAULT_CALIBER_CONFIG.interactiveNeverPaced !== true) {
  fail("exemption-default", true, String(DEFAULT_CALIBER_CONFIG.interactiveNeverPaced))
}
note("exemption", "interactiveNeverPaced defaults true (foreground pace-free by default)")

// The two defaults, pinned as literals (text pins, labeled: the stamp is
// consumed before any observation point, so behavior cannot distinguish them
// — X-2 proved single-flow pace ignores tin entirely).
{
  const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8")
  const provider = src("../src/caliber/adapter/provider.ts")
  const seam = src("../src/caliber/adapter/caliber-adapter.ts")
  const loop = src("../src/caliber/adapter/governed-loop.ts")
  if (!provider.includes('(tin ?? "interactive")')) fail("default-provider", '(tin ?? "interactive")', "moved")
  if (!seam.includes('?? "bulk"')) fail("default-seam", '?? "bulk"', "moved")
  if (!loop.includes('tin = "bulk"')) fail("default-loop", 'tin = "bulk"', "moved")
  note("defaults", 'provider stamps interactive; seam/loop pace bulk (literals pinned)')
}

console.log("TIN-OK faculty resolved")
