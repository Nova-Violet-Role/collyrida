// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Governor } from "../src/caliber/governor"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"

// Defer: a send that would have been capped is not sent at all.
//
// Patience already says "wait at most this long". Deferral says the other half of
// the same sentence: "and if that was not long enough, do not send". A user who
// would rather fail fast than block for ten seconds declares it.
//
// The law is narrow and it is the whole point: deferral only ever removes a send
// that was ALREADY being capped. It cannot touch a send that fit inside
// patience, so turning it on can never change a send that would have gone out
// promptly.
//
// Reference: `CakeScheduler.cs:385` drops an item rather than serving it. Same
// shape — the item is not served — one level up, at the departure.

const deep = { ...DEFAULT_CALIBER_CONFIG, burstAllowanceTokens: 0 }

/** A governor that will compute a deep deficit: a huge send on an empty bucket. */
const burdened = (envelope?: { patienceMs?: number; deferWhenCapped?: boolean }) =>
  new Governor(deep, () => 0, envelope)

describe("deferring a send that would have been capped", () => {
  test("without deferral a capped send is still sent, after the cap", () => {
    const g = burdened({ patienceMs: 250 })
    const pace = g.pace("scope", "bulk", 1_000_000, "flow")
    expect(pace.deferred).toBe(false)
    expect(pace.delayMs).toBe(250)
  })

  test("with deferral the same send is not sent at all", () => {
    const g = burdened({ patienceMs: 250, deferWhenCapped: true })
    const pace = g.pace("scope", "bulk", 1_000_000, "flow")
    expect(pace.deferred).toBe(true)
    expect(pace.delayMs).toBe(0)
  })

  test("a send inside patience is never deferred", () => {
    // A small send on a healthy bucket: no deficit, no CoDel signal, no wait.
    const g = burdened({ patienceMs: 250, deferWhenCapped: true })
    const pace = g.pace("scope", "bulk", 0, "flow")
    expect(pace.deferred).toBe(false)
    expect(pace.delayMs).toBe(0)
  })

  test("deferral cannot change a send that fits inside patience", () => {
    // The same input, with and without deferral, must agree unless the cap was
    // actually hit. This is the property that makes the switch safe to turn on.
    const without = burdened({ patienceMs: 10_000 })
    const withDefer = burdened({ patienceMs: 10_000, deferWhenCapped: true })
    for (const cost of [0, 1, 10, 100]) {
      const a = without.pace("s", "bulk", cost, "f")
      const b = withDefer.pace("s", "bulk", cost, "f")
      expect(b.deferred).toBe(false)
      expect(b.delayMs).toBe(a.delayMs)
    }
  })

  test("a deferred send is not charged a delay it never waits", () => {
    const g = burdened({ patienceMs: 250, deferWhenCapped: true })
    const pace = g.pace("scope", "bulk", 1_000_000, "flow")
    expect(pace.deferred).toBe(true)
    expect(pace.delayMs).toBe(0)
    expect(pace.cappedMs).toBe(250)
  })

  test("paceDelayMs keeps its old behaviour when deferral is off", () => {
    const g = burdened({ patienceMs: 250 })
    expect(g.paceDelayMs("scope", "bulk", 1_000_000, "flow")).toBe(250)
  })

  test("paceDelayMs reports the cap even when the send is deferred", () => {
    // A caller that ignores `deferred` must not silently sleep forever: it gets
    // the capped value, and the deferral is visible only through `pace`.
    const g = burdened({ patienceMs: 250, deferWhenCapped: true })
    expect(g.paceDelayMs("scope", "bulk", 1_000_000, "flow")).toBe(250)
  })

  test("deferral does not change the charge", () => {
    // A deferred send still spent its estimate on the bucket: the decision to
    // send was made, the tokens were reserved, and the bill follows the send.
    const without = burdened({ patienceMs: 250 })
    const withDefer = burdened({ patienceMs: 250, deferWhenCapped: true })
    without.pace("s", "bulk", 1000, "f")
    withDefer.pace("s", "bulk", 1000, "f")
    expect(withDefer.stats("s")?.chargedTokens).toBe(without.stats("s")?.chargedTokens)
  })
})
