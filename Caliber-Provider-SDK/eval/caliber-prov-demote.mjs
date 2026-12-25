// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: the demote guard at its threshold.
//
// One question, one instrument: when endpoints fail, the pool must take the
// sick ones out of service — but never the last healthy one. A scripted loss
// replay against the real `EndpointPool` records the healthy set, the demoted
// set, and what `pick` yields after every failure, through demotion, refusal,
// and cooldown return. Virtual clock throughout.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { EndpointPool } from "../src/caliber/pool.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_DEMOTE_JSON ?? join(HERE, "prov-demote.json")

const ENDPOINTS = ["ep-a", "ep-b", "ep-c"]
const FAILURES_TO_DEMOTE = Number(process.env.PROV_DEMOTE_THRESHOLD ?? 3)
const COOLDOWN_MS = Number(process.env.PROV_DEMOTE_COOLDOWN ?? 5_000)

let now = 0
const clock = { now: () => now, advance: (ms) => (now += Math.max(0, ms)) }
const pool = new EndpointPool(ENDPOINTS, { failuresToDemote: FAILURES_TO_DEMOTE, cooldownMs: COOLDOWN_MS, now: () => clock.now() })

const failures = { "ep-a": 0, "ep-b": 0, "ep-c": 0 }
const steps = []
const record = (action) => {
  const state = pool.state()
  steps.push({
    step: steps.length,
    action,
    healthy: state.healthy,
    healthyCount: state.healthy.length,
    demoted: state.demoted,
    failures: { ...failures },
    pick: pool.pick(),
  })
}

record("start: all healthy")
for (let i = 1; i <= 3; i++) {
  pool.reportLoss("ep-a")
  failures["ep-a"] += 1
  record(`loss ${i} on ep-a`)
}
for (let i = 1; i <= 3; i++) {
  pool.reportLoss("ep-b")
  failures["ep-b"] += 1
  record(`loss ${i} on ep-b`)
}
for (let i = 1; i <= 3; i++) {
  pool.reportLoss("ep-c")
  failures["ep-c"] += 1
  record(`loss ${i} on ep-c`)
}
clock.advance(COOLDOWN_MS + 1)
record("cooldown expired")

const refused = steps.find((s) => s.action === "loss 3 on ep-c")
const doc = {
  generatedAt: new Date().toISOString(),
  config: { endpoints: ENDPOINTS, failuresToDemote: FAILURES_TO_DEMOTE, cooldownMs: COOLDOWN_MS },
  steps,
  guard: {
    demotedAtThreshold: steps.find((s) => s.action === "loss 3 on ep-a").demoted,
    lastHealthyKept: refused.healthy,
    lastHealthyFailures: refused.failures["ep-c"],
    pickNeverEmpty: steps.every((s) => s.pick !== undefined),
    returnedAfterCooldown: steps[steps.length - 1].healthy,
  },
}

await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")
console.log(`PROV-DEMOTE-OK steps=${steps.length} path=${OUT_PATH}`)
