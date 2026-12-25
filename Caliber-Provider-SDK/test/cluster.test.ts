// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Cluster } from "../src/caliber/cluster"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber"

describe("cluster: one ceiling over many endpoints", () => {
  const cfg = {
    ...DEFAULT_CALIBER_CONFIG,
    sustainableTokensPerMin: 60_000,
    burstAllowanceTokens: 10_000,
  }

  test("a lone endpoint takes the whole global budget", () => {
    let now = 0
    const cluster = new Cluster(cfg, () => now)
    expect(cluster.delayMs("https://eu.example.com/v1", "bulk", 100, "f1")).toBe(0)
  })

  test("two endpoints cannot each spend the full budget", () => {
    // Without a root, each scope refills at the full rate and neither is ever
    // delayed. With a root, the second endpoint inherits the first's debt.
    let now = 0
    const cluster = new Cluster(cfg, () => now)
    // Drain the global bucket through endpoint A.
    const a = cluster.delayMs("https://eu.example.com/v1", "bulk", 8_000, "fa")
    // Endpoint B has its own clean scope, but the root is now in debt.
    const b = cluster.delayMs("https://us.example.com/v1", "bulk", 8_000, "fb")
    expect(a).toBe(0)
    expect(b).toBeGreaterThan(0)
  })

  test("a quiet period restores the global budget", () => {
    let now = 0
    const cluster = new Cluster(cfg, () => now)
    cluster.delayMs("https://eu.example.com/v1", "bulk", 50_000, "fa")
    now += 120_000
    expect(cluster.delayMs("https://us.example.com/v1", "bulk", 100, "fb")).toBe(0)
  })

  test("the cluster delay is at least the root's verdict", () => {
    let now = 0
    const cluster = new Cluster(cfg, () => now)
    cluster.delayMs("https://eu.example.com/v1", "bulk", 30_000, "fa")
    const d = cluster.delayMs("https://us.example.com/v1", "bulk", 100, "fb")
    expect(d).toBeGreaterThan(0)
    expect(d).toBeLessThanOrEqual(10_000)
  })

  test("the static split never sums past the global budget", () => {
    const slices = Cluster.split(60_000, [100, 50, 12, 12, 50])
    const sum = slices.reduce((a, b) => a + b, 0)
    expect(sum).toBeLessThanOrEqual(60_000)
  })

  test("a lone scope takes the whole split", () => {
    expect(Cluster.split(60_000, [100])[0]).toBe(60_000)
  })

  test("an empty split is empty", () => {
    expect(Cluster.split(60_000, [])).toEqual([])
  })

  test("reports the root state for operators", () => {
    let now = 0
    const cluster = new Cluster(cfg, () => now)
    cluster.delayMs("https://eu.example.com/v1", "bulk", 1_000, "fa")
    const state = cluster.state()
    expect(state.tokens).toBeLessThanOrEqual(cfg.burstAllowanceTokens)
    expect(state.scopes).toContain("https://eu.example.com/v1")
  })
})
