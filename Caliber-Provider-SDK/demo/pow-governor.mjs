// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T8-2 PoW: governor + envelope + queue through the PROVIDER shipped build.
// Run: bun demo/pow-governor.mjs (from Caliber-Provider-SDK). Expect POW-GOVERNOR-OK.
import { Governor } from "../dist/src/caliber/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist/src/caliber/types.js"
import { nestEnvelope, patienceOf } from "../dist/src/caliber/envelope.js"
import { FlowQueue } from "../dist/src/caliber/adapter/caliber-adapter.js"

const fail = (exp, expected, actual) => {
  console.error(`POW-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`POW-GOVERNOR exp=${exp} ${detail}`)

// Governor: pace, settle, loss, stats shape.
{
  const governor = new Governor({ ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 })
  const delay = await governor.paceDelayMs("pow", "bulk", 604, "f")
  if (!Number.isFinite(delay) || delay < 0) fail("pace", "finite >= 0", String(delay))
  governor.settle("pow", "f", 604)
  const stats = governor.stats("pow")
  if (stats?.chargedTokens !== 604) fail("settle", 604, stats?.chargedTokens)
  governor.onLoss("pow", "rate-limit")
  if (governor.stats("pow")?.lossCount !== 1) fail("loss", 1, "other")
  if (typeof stats?.cwnd !== "number" || typeof stats?.mode !== "string") fail("stats-shape", "cwnd/mode", "missing")
  note("governor", `pace=${delay}ms charged=604 loss=1 cwnd=${stats.cwnd} mode=${stats.mode}`)
}

// Forgive: a paced estimate removed before settle leaves nothing charged.
{
  const governor = new Governor({ ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000 })
  await governor.paceDelayMs("pow", "bulk", 604, "f")
  const paced = governor.stats("pow")?.chargedTokens ?? -1
  governor.forgive("pow", "f", 604)
  const forgiven = governor.stats("pow")?.chargedTokens ?? -1
  if (paced !== 604 || forgiven !== 0) fail("forgive", "604 then 0", `${paced} then ${forgiven}`)
  note("forgive", "paced 604, forgiven to 0")
}

// Envelope: clamp + patience + greedy-unchanged.
{
  const fence = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000, burstAllowanceTokens: 20000 }
  const nested = nestEnvelope(fence, { budgetTokensPerMin: 10000, burstAllowanceTokens: 50000, patienceMs: 500 })
  if (nested.sustainableTokensPerMin !== 10000 || nested.burstAllowanceTokens !== 20000) fail("nest", "10000/20000", "other")
  if (patienceOf({ patienceMs: 500 }, 3000) !== 500) fail("patience", 500, "other")
  const greedy = nestEnvelope(fence, { budgetTokensPerMin: 999999, burstAllowanceTokens: 999999 })
  if (greedy.sustainableTokensPerMin !== 60000) fail("greedy", "fence holds", "moved")
  note("envelope", "clamp 10000/20000/500, greedy holds")
}

// Queue: frozen clock, order + slot + independence.
{
  const q = new FlowQueue(() => 1000, () => Promise.resolve())
  const order = []
  await q.enqueue("f", 10, async () => order.push(1))
  await q.enqueue("f", 10, async () => order.push(2))
  if (order.join("") !== "12" || q.peek("f") !== 1020 || q.peek("g") !== 0) {
    fail("queue", "12/1020/0", `${order.join("")}/${q.peek("f")}/${q.peek("g")}`)
  }
  note("queue", "order 12, slot 1020, flows independent")
}

console.log("POW-GOVERNOR-OK exps=4")
