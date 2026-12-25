// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Welford } from "../src/caliber/welford"

// Welford: running mean and variance in constant memory.
//
// The engine knows the round-trip mean (EWMA at alpha 0.125 in `yeah.ts`) and the
// round-trip minimum (a 32-sample array recomputed with `Math.min` on every
// observe in `codel.ts`). It has never known the VARIANCE, and variance is what
// separates a real queue building from one noisy sample.
//
// The reference is a running implementation, not a textbook:
// `C:/SDC-Perfect/src/Complexdnscrypt/DnsEngine/WelfordAccumulator.cs`, whose own
// comment pins the exact sequence and states the sample form explicitly —
// `sqrt(m2 / (n - 1))`, reported only once `n >= 2`, zero before that.
//
// Two things must hold, and the second is the whole reason Welford exists:
//   * the running variance matches a two-pass computation;
//   * one huge outlier does not move the mean the way the naive form would.

const twoPassVariance = (xs: number[]): number => {
  if (xs.length < 2) return 0
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const ss = xs.reduce((a, b) => a + (b - mean) * (b - mean), 0)
  return ss / (xs.length - 1)
}

describe("Welford tracks mean and variance in one pass", () => {
  test("no samples means no statistics", () => {
    const w = new Welford()
    expect(w.count).toBe(0)
    expect(w.mean).toBe(0)
    expect(w.variance).toBe(0)
    expect(w.stdDev).toBe(0)
  })

  test("one sample gives its own mean and no variance", () => {
    const w = new Welford()
    w.add(100)
    expect(w.count).toBe(1)
    expect(w.mean).toBe(100)
    expect(w.variance).toBe(0)
    expect(w.stdDev).toBe(0)
  })

  test("the running variance matches a two-pass computation", () => {
    const samples = [42, 38, 51, 47, 60, 44, 39, 55]
    const w = new Welford()
    for (const x of samples) w.add(x)
    expect(w.mean).toBeCloseTo(samples.reduce((a, b) => a + b, 0) / samples.length, 10)
    expect(w.variance).toBeCloseTo(twoPassVariance(samples), 10)
    expect(w.stdDev).toBeCloseTo(Math.sqrt(twoPassVariance(samples)), 10)
  })

  test("variance is never negative, whatever the stream", () => {
    const w = new Welford()
    for (const x of [5, 5, 5, 5]) {
      w.add(x)
      expect(w.variance).toBeGreaterThanOrEqual(0)
    }
    expect(w.variance).toBe(0)
  })

  test("a constant stream has zero variance", () => {
    const w = new Welford()
    for (let i = 0; i < 50; i++) w.add(250)
    expect(w.mean).toBe(250)
    expect(w.variance).toBe(0)
  })

  test("one huge outlier does not move the mean past its own weight", () => {
    // The naive sum-of-squares form loses precision on large values; the mean
    // moves by exactly one sample's share, no more.
    const steady = Array.from({ length: 100 }, () => 100)
    const w = new Welford()
    for (const x of steady) w.add(x)
    expect(w.mean).toBeCloseTo(100, 9)

    w.add(1_000_000)
    const expected = (100 * 100 + 1_000_000) / 101
    expect(w.mean).toBeCloseTo(expected, 6)
    // One outlier among 101 samples moves the mean by its own 1/101 share.
    expect(w.mean).toBeLessThan(expected + 1e-6)
  })

  test("the variance is the sample form, not the population form", () => {
    // The reference reports sqrt(m2 / (n - 1)). A population form would divide
    // by n and disagree here by a factor of n/(n-1) = 4/3.
    const samples = [10, 20, 30, 40]
    const w = new Welford()
    for (const x of samples) w.add(x)
    const population = samples.reduce((a, b) => a + (b - 30) ** 2, 0) / samples.length
    expect(w.variance).toBeCloseTo(twoPassVariance(samples), 10)
    expect(w.variance).not.toBeCloseTo(population, 6)
  })

  test("reset returns to the pristine state", () => {
    const w = new Welford()
    for (const x of [1, 2, 3]) w.add(x)
    w.reset()
    expect(w.count).toBe(0)
    expect(w.mean).toBe(0)
    expect(w.variance).toBe(0)
  })
})
