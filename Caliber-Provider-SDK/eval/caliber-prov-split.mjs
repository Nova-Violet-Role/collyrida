// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: Cluster.split across processes.
//
// Two questions, one instrument: do the static slices cover the budget without
// ever summing past it, and what does the static split cost when demand skews?
// The first is read off the real `Cluster.split`; the second replays one
// skewed demand vector against those same slices — the idle slice stands
// stranded while the hungry process goes unmet, because a static split cannot
// reallocate.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Cluster } from "../src/caliber/cluster.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_SPLIT_JSON ?? join(HERE, "prov-split.json")

const GLOBAL = Number(process.env.PROV_SPLIT_GLOBAL ?? 60_000)
const WEIGHT_SETS = [[1], [3, 1], [1, 1, 1, 1], [100, 50, 12]]

const cases = WEIGHT_SETS.map((weights) => {
  const slices = Cluster.split(GLOBAL, weights)
  const sum = slices.reduce((a, b) => a + b, 0)
  return { weights, slices, sum, leftover: GLOBAL - sum, withinWhole: sum <= GLOBAL }
})

// One skewed replay: process 0 needs twice its slice, process 3 needs nothing.
const skewWeights = [1, 1, 1, 1]
const skewSlices = Cluster.split(GLOBAL, skewWeights)
const skewDemand = [skewSlices[0] * 2, skewSlices[1], skewSlices[2], 0]
const skewUnmet = Math.max(0, skewDemand[0] - skewSlices[0])
const skewStranded = skewSlices[3]

const doc = {
  generatedAt: new Date().toISOString(),
  globalPerMin: GLOBAL,
  cases,
  skew: { weights: skewWeights, slices: skewSlices, demand: skewDemand, unmet: skewUnmet, stranded: skewStranded },
}

await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")
console.log(`PROV-SPLIT-OK cases=${cases.length} path=${OUT_PATH}`)
