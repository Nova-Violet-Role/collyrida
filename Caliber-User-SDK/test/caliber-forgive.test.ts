// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Governor } from "../src/caliber/governor"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"

// RED: a failed attempt must not keep its estimate (RRD-17).
//
// `pace` charges the estimate immediately; when the send fails the seam
// forgives exactly that charge, so a retried turn ends at the bill —
// `max(sum, bill)` becomes `bill`. Forgive releases the CHARGE, not the
// bucket deficit: failed sends used the link, so future pacing stays
// conservative while the token accounting is restored.

describe("Governor.forgive", () => {
  test("pace, forgive, pace, settle ends exactly at the bill", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.forgive("s", "f", 400)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.settle("s", "f", 604)
    expect(gov.stats("s")?.chargedTokens).toBe(604)
  })

  test("forgive without a pace is a no-op", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.forgive("s", "f", 400)
    expect(gov.stats("s")).toBeUndefined()
  })

  test("over-forgive clamps to pending, then settle charges the full bill", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", 100, "f")
    gov.forgive("s", "f", 500)
    expect(gov.stats("s")?.chargedTokens).toBe(0)
    gov.settle("s", "f", 604)
    expect(gov.stats("s")?.chargedTokens).toBe(604)
  })

  test("double forgive is absorbed", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.forgive("s", "f", 400)
    gov.forgive("s", "f", 400)
    expect(gov.stats("s")?.chargedTokens).toBe(0)
    gov.settle("s", "f", 604)
    expect(gov.stats("s")?.chargedTokens).toBe(604)
  })

  test("forgive after settle finds nothing pending", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.settle("s", "f", 604)
    gov.forgive("s", "f", 400)
    expect(gov.stats("s")?.chargedTokens).toBe(604)
  })
})

describe("an unusable number cannot poison the charge counters", () => {
  // Counterexamples from the fragment-6 probe (2026-12-25): Math.max and
  // Math.min pass NaN through, so a NaN bill charged NaN into
  // chargedTokens permanently and an infinite bill charged Infinity.
  // A count that is not a usable count is no report at all.
  test("a NaN bill is no report: the estimate stands and the turn can still settle", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.settle("s", "f", Number.NaN)
    expect(gov.stats("s")?.chargedTokens).toBe(400)
    gov.settle("s", "f", 604)
    expect(gov.stats("s")?.chargedTokens).toBe(604)
  })

  test("an infinite bill is no report either", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.settle("s", "f", Number.POSITIVE_INFINITY)
    expect(gov.stats("s")?.chargedTokens).toBe(400)
  })

  test("a NaN estimate and a NaN forgive charge and forgive nothing", () => {
    const gov = new Governor(DEFAULT_CALIBER_CONFIG)
    gov.paceDelayMs("s", "bulk", Number.NaN, "f")
    expect(gov.stats("s")?.chargedTokens).toBe(0)
    gov.paceDelayMs("s", "bulk", 400, "f")
    gov.forgive("s", "f", Number.NaN)
    expect(gov.stats("s")?.chargedTokens).toBe(400)
  })
})
