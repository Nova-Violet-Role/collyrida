// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: the two ledgers, through the provider seam.
//
// One question, one instrument: does every settled turn charge exactly the
// provider's bill? Six turns run through a bare Governor — pace on a deliberate
// under-estimate, settle on the bill — and the charged delta per turn must
// equal that turn's bill. Same six bills as the user side's figure, so the two
// are comparable arms of one figure. The pre-fix turn is pinned at 604 billed
// / 628 charged (the Nov 28 user billing snapshot, recorded double charge),
// labeled as history. Virtual clock throughout.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Governor } from "../src/caliber/governor.ts"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_LEDGERS_JSON ?? join(HERE, "prov-ledgers.json")

const BILLS = [604, 1200, 800, 1500, 950, 2000]
const SCOPE = "https://fleet-ep-0.example/v1"

const CFG = {
  ...DEFAULT_CALIBER_CONFIG,
  interactiveNeverPaced: false,
}

let now = 0
const governor = new Governor(CFG, () => now)

const turns = []
let prev = 0
BILLS.forEach((bill, t) => {
  const flow = `ledger-${t + 1}`
  const estimate = Math.max(1, Math.round(bill * 0.3))
  const pace = governor.paceDelayMs(SCOPE, "bulk", estimate, flow)
  now += Math.max(pace, 1)
  governor.settle(SCOPE, flow, bill)
  const cum = governor.stats(SCOPE)?.chargedTokens ?? 0
  turns.push({ turn: t + 1, estimate, billed: bill, charged: cum - prev, cumulativeCharged: cum })
  prev = cum
})

// Pinned, not read: the user billing snapshot has since been re-measured at
// 604/604 (the fix working), so the pre-fix turn survives only here, labeled.
const historical = { billed: 604, charged: 628, source: "Caliber-User-SDK/eval/eval-billing.json as of Nov 28, pre-fix turn" }

const doc = { generatedAt: new Date().toISOString(), seam: "Governor pace/settle direct", turns, historical }
await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")

const problems = turns.filter((t) => t.charged !== t.billed).map((t) => `turn ${t.turn}: charged ${t.charged}, billed ${t.billed}`)
if (problems.length > 0) {
  for (const p of problems) console.log(`PROV-LEDGERS-FAILED ${p}`)
  process.exit(1)
}
console.log(`PROV-LEDGERS-OK turns=${turns.length} historical=${historical.billed}/${historical.charged}`)
