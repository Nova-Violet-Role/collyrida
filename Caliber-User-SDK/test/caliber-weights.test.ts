// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { fairShare } from "../src/caliber/cake"
import { TIN_WEIGHT, DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"
import type { CaliberConfig, CaliberWeights } from "../src/caliber/types"

// The user declares the weights.
//
// `tin` already names a class, and the class already carries a weight — 100 for
// interactive, 50 for bulk, 12 for probe. What a user could not do is say that
// their own bulk traffic deserves more than the default. That is the declaration
// this file asks for: the weight operation, made the user's rather than the
// provider's.
//
// Freezing the weights in a const made one thing unreachable: a zero total. With
// the const, every flow contributes at least 12, so the divisor in `fairShare`
// is never zero. The moment the weights are declarable, a user can declare every
// class zero — and `0 / 0` is `NaN`, which then flows into the rate, the bucket
// and the ledger. That is the defect this fragment must not ship.

const cfg: CaliberConfig = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 120_000, burstAllowanceTokens: 40_000 }

const flows = [
  { id: "session", tin: "interactive" as const },
  { id: "compaction", tin: "bulk" as const },
  { id: "titles", tin: "probe" as const },
]

const sumOf = (shares: Map<string, { sustainable: number; burst: number }>): number =>
  [...shares.values()].reduce((total, share) => total + share.sustainable, 0)

const allFinite = (shares: Map<string, { sustainable: number; burst: number }>): boolean =>
  [...shares.values()].every((share) => Number.isFinite(share.sustainable) && Number.isFinite(share.burst))

describe("the class weights are the user's to declare", () => {
  test("without a declaration the weights are the documented default", () => {
    const shares = fairShare(flows, cfg)
    expect(TIN_WEIGHT.interactive).toBe(100)
    expect(TIN_WEIGHT.bulk).toBe(50)
    expect(TIN_WEIGHT.probe).toBe(12)
    expect(shares.get("session")?.sustainable).toBeGreaterThan(shares.get("compaction")?.sustainable ?? 0)
  })

  test("a declared weight changes who gets how much", () => {
    const declared: CaliberWeights = { interactive: 100, bulk: 300, probe: 12 }
    const shares = fairShare(flows, cfg, declared)
    const bulk = shares.get("compaction")?.sustainable ?? 0
    const interactive = shares.get("session")?.sustainable ?? 0
    expect(bulk).toBeGreaterThan(interactive)
  })

  test("the shares still partition the pool for any declared weights", () => {
    for (const declared of [
      { interactive: 1, bulk: 1, probe: 1 },
      { interactive: 1000, bulk: 7, probe: 3 },
      { interactive: 100, bulk: 300, probe: 12 },
    ] as CaliberWeights[]) {
      const shares = fairShare(flows, cfg, declared)
      expect(sumOf(shares)).toBeLessThanOrEqual(cfg.sustainableTokensPerMin)
      expect(allFinite(shares)).toBe(true)
    }
  })

  test("every class declared zero yields zero shares, never NaN", () => {
    // The defect a frozen const made unreachable. A zero total must produce a
    // zero share — bounded and dead — rather than an undefined one that spreads
    // through the rate, the bucket and the ledger.
    const declared: CaliberWeights = { interactive: 0, bulk: 0, probe: 0 }
    const shares = fairShare(flows, cfg, declared)
    expect(allFinite(shares)).toBe(true)
    expect(sumOf(shares)).toBe(0)
  })

  test("a negative declared weight is treated as zero, never as a negative share", () => {
    const declared: CaliberWeights = { interactive: 100, bulk: -50, probe: 12 }
    const shares = fairShare(flows, cfg, declared)
    const bulk = shares.get("compaction")?.sustainable ?? 0
    expect(bulk).toBeGreaterThanOrEqual(0)
    expect(allFinite(shares)).toBe(true)
    expect(sumOf(shares)).toBeLessThanOrEqual(cfg.sustainableTokensPerMin)
  })
})
