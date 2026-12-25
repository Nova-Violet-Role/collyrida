// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { CoDel } from "../src/caliber/codel"

// The target latency is derived, not typed.
//
// The engine used to give every provider the same 2 000 ms target. That is wrong
// in both directions: a clean link pays for a queue that is not there, and a
// noisy one treats real queueing as noise. The target now comes from the
// measured spread — three sigmas of Welford's sample standard deviation, floored
// so a clean link still has one, capped by the configured value so a
// pathological spread cannot switch pacing off.
//
// These are the two links the roadmap asks to be proved: a clean one and a noisy
// one, measured against each other.

const CLEAN = [100, 101, 100, 99, 100, 101, 100, 100, 99, 101, 100, 100]
const NOISY = [100, 180, 95, 210, 88, 195, 105, 230, 92, 175, 110, 205]

const feed = (codel: CoDel, samples: number[]): CoDel => {
  for (const s of samples) codel.observe(s)
  return codel
}

describe("the CoDel target is derived from the measured spread", () => {
  test("before two samples there is no spread, so the configured target stands", () => {
    const codel = new CoDel(2_000)
    expect(codel.targetLatencyMs).toBe(2_000)
    codel.observe(100)
    expect(codel.targetLatencyMs).toBe(2_000)
  })

  test("a clean link derives a target far below the configured 2 000 ms", () => {
    const codel = feed(new CoDel(2_000), CLEAN)
    expect(codel.jitterMs).toBeGreaterThan(0)
    expect(codel.targetLatencyMs).toBeLessThan(2_000)
    // Three sigmas of a stream that stays within 99..101 is a few milliseconds,
    // so the 50 ms floor is what holds it.
    expect(codel.targetLatencyMs).toBe(50)
  })

  test("a noisy link derives a wider target than a clean one", () => {
    const clean = feed(new CoDel(2_000), CLEAN)
    const noisy = feed(new CoDel(2_000), NOISY)
    expect(noisy.jitterMs).toBeGreaterThan(clean.jitterMs)
    expect(noisy.targetLatencyMs).toBeGreaterThan(clean.targetLatencyMs)
  })

  test("the configured value is a ceiling, never exceeded", () => {
    const codel = feed(new CoDel(120), NOISY)
    expect(codel.targetLatencyMs).toBeLessThanOrEqual(120)
  })

  test("the floor holds when the spread is tiny", () => {
    const codel = feed(new CoDel(2_000), [100, 100, 100, 100])
    expect(codel.targetLatencyMs).toBe(50)
  })

  test("the floor is O(1) and the array is gone", () => {
    // The 32-sample array is replaced by a true minimum with a leaky drift. A
    // new low is taken instantly; the floor drifts upward to re-learn.
    const codel = new CoDel(2_000)
    codel.observe(500)
    expect(codel.minRttMs).toBe(500)
    codel.observe(400)
    expect(codel.minRttMs).toBe(400)
    codel.observe(900)
    // Above the floor: drift, not adoption.
    expect(codel.minRttMs).toBeGreaterThan(400)
    expect(codel.minRttMs).toBeLessThan(900)
  })

  test("a clean link and a noisy one do not get the same pace for the same RTT", () => {
    const clean = feed(new CoDel(2_000), CLEAN)
    const noisy = feed(new CoDel(2_000), NOISY)
    const rtt = 400
    expect(clean.paceDelayMs(rtt)).toBeGreaterThan(noisy.paceDelayMs(rtt))
  })
})
