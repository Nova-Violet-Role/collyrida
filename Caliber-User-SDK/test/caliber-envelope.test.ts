// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Governor } from "../src/caliber/governor"
import { fairShare } from "../src/caliber/cake"
import { nestEnvelope, patienceOf } from "../src/caliber/envelope"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"
import type { CaliberEnvelope } from "../src/caliber/types"

// The user's own envelope.
//
// The provider sets the window; the user distributes inside it. An envelope is
// the user's second, tighter set of the same kinds of bound — their own budget,
// their own burst, their own patience — and the engine takes the smaller of the
// two. That is the nesting rule, and it has one consequence worth stating as a
// test: a user envelope above the provider's fence buys nothing. The fence is
// the fence.
//
// The other direction matters just as much. A user envelope below the fence
// must actually tighten, or the declaration is decoration.

const fence = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 120_000, burstAllowanceTokens: 40_000 }

const touched = (governor: Governor): void => {
  governor.paceDelayMs("scope", "bulk", 1, "flow")
}

describe("the user's envelope is nested inside the provider's fence", () => {
  test("a budget below the fence tightens the rate the flow is held to", () => {
    const fenceOnly = new Governor(fence, () => 0)
    const tightened = new Governor(fence, () => 0, { budgetTokensPerMin: 30_000 })
    touched(fenceOnly)
    touched(tightened)
    const before = fenceOnly.stats("scope")?.flowRatePerMin ?? 0
    const after = tightened.stats("scope")?.flowRatePerMin ?? 0
    expect(after).toBeLessThan(before)
    expect(after).toBeGreaterThan(0)
  })

  test("a budget above the fence gains nothing — the fence is the fence", () => {
    const fenceOnly = new Governor(fence, () => 0)
    const ignored = new Governor(fence, () => 0, { budgetTokensPerMin: 900_000 })
    touched(fenceOnly)
    touched(ignored)
    expect(ignored.stats("scope")?.flowRatePerMin).toBe(fenceOnly.stats("scope")?.flowRatePerMin)
  })

  test("no envelope at all leaves the fence untouched", () => {
    const fenceOnly = new Governor(fence, () => 0)
    touched(fenceOnly)
    expect(fenceOnly.stats("scope")?.flowRatePerMin).toBeGreaterThan(0)
  })

  test("patience caps the wait the user will accept", () => {
    const deep = { ...fence, burstAllowanceTokens: 0 }
    const unbounded = new Governor(deep, () => 0)
    const bounded = new Governor(deep, () => 0, { patienceMs: 250 })
    expect(unbounded.paceDelayMs("scope", "bulk", 1_000_000, "flow")).toBe(10_000)
    expect(bounded.paceDelayMs("scope", "bulk", 1_000_000, "flow")).toBe(250)
  })

  test("patience above the hard cap is ignored", () => {
    const deep = { ...fence, burstAllowanceTokens: 0 }
    const governor = new Governor(deep, () => 0, { patienceMs: 60_000 })
    expect(governor.paceDelayMs("scope", "bulk", 1_000_000, "flow")).toBe(10_000)
  })
})

describe("the envelope is a partition, not a new instrument", () => {
  const envelope: CaliberEnvelope = { budgetTokensPerMin: 30_000, burstAllowanceTokens: 10_000 }

  test("the nested config is the smaller of the two, field by field", () => {
    const nested = nestEnvelope(fence, envelope)
    expect(nested.sustainableTokensPerMin).toBe(30_000)
    expect(nested.burstAllowanceTokens).toBe(10_000)
    expect(nested.targetLatencyMs).toBe(fence.targetLatencyMs)
  })

  test("a nested config can never exceed the fence on any field it touches", () => {
    const nested = nestEnvelope(fence, { budgetTokensPerMin: 900_000, burstAllowanceTokens: 900_000 })
    expect(nested.sustainableTokensPerMin).toBeLessThanOrEqual(fence.sustainableTokensPerMin)
    expect(nested.burstAllowanceTokens).toBeLessThanOrEqual(fence.burstAllowanceTokens)
  })

  test("the flows' shares still sum to no more than the nested budget", () => {
    const nested = nestEnvelope(fence, envelope)
    const flows = [
      { id: "session", tin: "interactive" as const },
      { id: "compaction", tin: "bulk" as const },
      { id: "titles", tin: "probe" as const },
    ]
    const shares = fairShare(flows, nested)
    const sum = [...shares.values()].reduce((total, share) => total + share.sustainable, 0)
    expect(sum).toBeLessThanOrEqual(nested.sustainableTokensPerMin)
  })
})

describe("an unusable declaration cannot switch pacing off", () => {
  // Counterexamples from the fragment-5 probe (2026-12-25): an unclamped
  // Math.min let a NaN budget nest to NaN, after which every pace delay
  // computed to zero — pacing silently dead under a declared envelope —
  // and a negative declaration nested to a negative pool and patience.
  test("a NaN budget is ignored: the fence stands and pacing stays alive", () => {
    const deep = { ...fence, burstAllowanceTokens: 0 }
    const governor = new Governor(deep, () => 0, { budgetTokensPerMin: Number.NaN })
    expect(governor.paceDelayMs("scope", "bulk", 1_000_000, "flow")).toBe(10_000)
  })

  test("a negative budget tightens to zero, never below it", () => {
    const nested = nestEnvelope(fence, { budgetTokensPerMin: -5, burstAllowanceTokens: -5 })
    expect(nested.sustainableTokensPerMin).toBe(0)
    expect(nested.burstAllowanceTokens).toBe(0)
  })

  test("unusable patience falls back to the hard cap or zero, never NaN or negative", () => {
    expect(patienceOf({ patienceMs: Number.NaN }, 10_000)).toBe(10_000)
    expect(patienceOf({ patienceMs: Number.POSITIVE_INFINITY }, 10_000)).toBe(10_000)
    expect(patienceOf({ patienceMs: -5 }, 10_000)).toBe(0)
  })
})
