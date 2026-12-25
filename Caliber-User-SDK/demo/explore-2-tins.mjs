// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore X-2: tin classes across pace/settle, the interactive exemption both
// ways, and envelope edge cases — against the shipped build.
// Run: bun demo/explore-2-tins.mjs. Expect EXPLORE-2-OK.
import { Governor } from "../dist-collyrida/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist-collyrida/types.js"
import { nestEnvelope, patienceOf } from "../dist-collyrida/envelope.js"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-2 exp=${exp} ${detail}`)

const BASE = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60000, burstAllowanceTokens: 20000 }

// E1 three tins, same cost, same governor shape: record the paces.
{
  const paces = {}
  for (const tin of ["interactive", "bulk", "probe"]) {
    const governor = new Governor({ ...BASE, interactiveNeverPaced: false })
    paces[tin] = await governor.paceDelayMs(`tin-${tin}`, tin, 604, "f")
  }
  if (!Object.values(paces).every((p) => Number.isFinite(p) && p >= 0)) {
    fail("tins-finite", "finite >= 0", JSON.stringify(paces))
  }
  note("tins", `interactive=${paces.interactive}ms bulk=${paces.bulk}ms probe=${paces.probe}ms`)
}

// E2 the exemption both ways, forced with a tiny budget and no burst.
{
  const tiny = { ...BASE, sustainableTokensPerMin: 1000, burstAllowanceTokens: 0 }
  const exempt = new Governor({ ...tiny, interactiveNeverPaced: true })
  const paced = new Governor({ ...tiny, interactiveNeverPaced: false })
  const exemptPace = await exempt.paceDelayMs("e", "interactive", 604, "f")
  const pacedPace = await paced.paceDelayMs("p", "interactive", 604, "f")
  if (exemptPace !== 0) fail("tin-exempt", 0, exemptPace)
  if (!(pacedPace > 0)) fail("tin-forced", "> 0", pacedPace)
  note("exemption", `neverPaced=${exemptPace}ms forced=${pacedPace}ms`)
}

// E3 envelope edges: undefined, empty, partial, zero.
{
  const fence = { ...BASE }
  if (nestEnvelope(fence, undefined) !== fence) fail("env-undefined", "same ref", "copy")
  const empty = nestEnvelope(fence, {})
  if (empty.sustainableTokensPerMin !== 60000 || empty.burstAllowanceTokens !== 20000) {
    fail("env-empty", "fence unchanged", "moved")
  }
  if (patienceOf({ patienceMs: 0 }, 3000) !== 0) fail("env-zero-patience", 0, "other")
  if (patienceOf(undefined, 3000) !== 3000) fail("env-no-patience", 3000, "other")
  const zeroBudget = nestEnvelope(fence, { budgetTokensPerMin: 0 })
  if (zeroBudget.sustainableTokensPerMin !== 0) fail("env-zero-budget", 0, "other")
  // Zero budget through a live governor: totality first, value recorded.
  const governor = new Governor({ ...BASE, sustainableTokensPerMin: 0, burstAllowanceTokens: 0 })
  let pace = null
  let threw = null
  try {
    pace = await governor.paceDelayMs("z", "bulk", 604, "f")
  } catch (error) {
    threw = String(error?.message ?? error).slice(0, 80)
  }
  if (threw !== null) fail("env-zero-total", "no throw", threw)
  if (!Number.isFinite(pace)) fail("env-zero-finite", "finite pace", String(pace))
  note("envelope-edges", `undefined=same-ref empty=unchanged patience0=0 zeroBudget-pace=${pace}ms`)
}

// E4 the envelope binds behaviorally: nested budget paces more than the fence.
{
  const run = async (envelope) => {
    const governor = new Governor(BASE, () => 0, envelope)
    let total = 0
    for (let i = 0; i < 120; i++) {
      total += await governor.paceDelayMs("s", "bulk", 604, "f")
      governor.settle("s", "f", 604)
    }
    return total
  }
  const fenceTotal = await run(undefined)
  const nestedTotal = await run({ budgetTokensPerMin: 10000 })
  if (!(nestedTotal >= fenceTotal)) fail("env-binds", `nested ${nestedTotal} >= fence ${fenceTotal}`, "inverted")
  note("envelope-binds", `fence-total=${fenceTotal}ms nested10k-total=${nestedTotal}ms`)
}

// E5 tins competing: three flows, one starved governor — the weights must show.
{
  const tiny = { ...BASE, sustainableTokensPerMin: 3000, burstAllowanceTokens: 1200, interactiveNeverPaced: false }
  const governor = new Governor(tiny)
  const paces = {}
  for (const tin of ["interactive", "bulk", "probe"]) {
    paces[tin] = await governor.paceDelayMs("compete", tin, 604, `flow-${tin}`)
  }
  note("tins-competing", `interactive=${paces.interactive}ms bulk=${paces.bulk}ms probe=${paces.probe}ms`)
  // Pinned: each flow's bucket starts full at its arrival-time share, so the
  // first flow takes the whole pool and late flows split the rest. If the
  // engine ever rebalances on join, this trips — that is the point.
  if (paces.interactive !== 0 || paces.bulk !== 10000 || paces.probe !== 10000) {
    fail("tins-arrival-order", "0/10000/10000", `${paces.interactive}/${paces.bulk}/${paces.probe}`)
  }
  // Order control: probe first. If the zero follows the order, it is the
  // burst, not the class.
  const governor2 = new Governor(tiny)
  const paces2 = {}
  for (const tin of ["probe", "bulk", "interactive"]) {
    paces2[tin] = await governor2.paceDelayMs("compete2", tin, 604, `flow-${tin}`)
  }
  note("tins-order-control", `probe=${paces2.probe}ms bulk=${paces2.bulk}ms interactive=${paces2.interactive}ms`)
  if (paces2.probe !== 0 || paces2.bulk !== 0 || paces2.interactive !== 0) {
    fail("tins-arrival-reverse", "0/0/0", `${paces2.probe}/${paces2.bulk}/${paces2.interactive}`)
  }
}

console.log("EXPLORE-2-OK exps=5")
