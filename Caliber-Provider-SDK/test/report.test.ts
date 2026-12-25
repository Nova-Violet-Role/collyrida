// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { Caliber } from "../src/caliber/service"
import { Cluster } from "../src/caliber/cluster"
import { EndpointPool } from "../src/caliber/pool"
import { snapshot } from "../src/caliber/report"

const cfg = {
  sustainableTokensPerMin: 60_000,
  burstAllowanceTokens: 10_000,
  targetLatencyMs: 2_000,
  codelSigmaMultiple: 3,
  toolSizing: false,
  interactiveNeverPaced: true,
}

describe("report: one aggregate view", () => {
  test("a snapshot names every scope with its window and losses", async () => {
    let now = 0
    const cluster = new Cluster(cfg, () => now)
    const service = Effect.runSync(
      Effect.provide(Caliber.Service, Caliber.layerWith({ enabled: true, sustainableTokensPerMin: 60_000 })),
    )
    cluster.delayMs("https://eu/v1", "bulk", 5_000, "fa")
    cluster.delayMs("https://us/v1", "bulk", 5_000, "fb")

    const snap = await snapshot({
      cluster,
      service: () => service,
      pool: new EndpointPool(["https://eu/v1", "https://us/v1"]),
    })

    expect(snap.root.tokens).toBeLessThanOrEqual(cfg.burstAllowanceTokens)
    expect(snap.root.ratePerMin).toBeGreaterThan(0)
    expect(snap.endpoints.length).toBe(2)
    // The service is a fresh instance with no traffic, so stats exist but the
    // counts are measured zeros — a `number` here is the distinction from the
    // `null` case below, where nothing measured anything.
    expect(typeof snap.endpoints[0].paced).toBe("number")
    expect(typeof snap.endpoints[0].losses).toBe("number")
  })

  test("a demoted endpoint is visible as unhealthy", async () => {
    const pool = new EndpointPool(["https://eu/v1", "https://us/v1"], { failuresToDemote: 1 })
    pool.reportLoss("https://eu/v1")
    const snap = await snapshot({ pool })
    const eu = snap.endpoints.find((e) => e.scope === "https://eu/v1")
    expect(eu?.healthy).toBe(false)
  })

  test("a missing layer contributes NOTHING, never a zero that looks like data", async () => {
    // Proved: CaliberReport.absent_is_not_zero. A `0` token balance and a `null`
    // token balance are different facts: one says the fleet is empty, the other
    // says nobody measured it. An operator acts on the first and must not be
    // handed it by accident.
    const snap = await snapshot({ pool: new EndpointPool(["https://a"]) })
    expect(snap.root.tokens).toBeNull()
    expect(snap.root.burst).toBeNull()
    expect(snap.root.ratePerMin).toBeNull()
    expect(snap.endpoints[0].window).toBeNull()
    expect(snap.endpoints[0].losses).toBeNull()
  })

  test("with no source at all the report is empty, not an error", async () => {
    // Proved: CaliberReport.no_source_no_rows, CaliberReport.row_count_empty.
    const snap = await snapshot({})
    expect(snap.endpoints).toEqual([])
    expect(snap.root.tokens).toBeNull()
  })

  test("every reported scope came from a source that holds it", async () => {
    // Proved: CaliberReport.report_mem — the report never invents a scope.
    const cluster = new Cluster(cfg, () => 0)
    cluster.delayMs("https://eu/v1", "bulk", 1_000, "fa")
    cluster.delayMs("https://us/v1", "bulk", 1_000, "fb")
    const snap = await snapshot({ cluster })
    const known = new Set(cluster.state().scopes)
    for (const row of snap.endpoints) expect(known.has(row.scope)).toBe(true)
  })

  test("the cluster is the authority: pool rows do not leak in", async () => {
    // Proved: CaliberReport.cluster_authoritative.
    const cluster = new Cluster(cfg, () => 0)
    cluster.delayMs("https://eu/v1", "bulk", 1_000, "fa")
    const pool = new EndpointPool(["https://eu/v1", "https://nowhere/v1"])
    const snap = await snapshot({ cluster, pool })
    expect(snap.endpoints.map((e) => e.scope)).toEqual(["https://eu/v1"])
  })

  test("the snapshot is JSON-serialisable for a metrics exporter", async () => {
    const cluster = new Cluster(cfg, () => 0)
    cluster.delayMs("https://eu/v1", "bulk", 1_000, "fa")
    const snap = await snapshot({ cluster, pool: new EndpointPool(["https://eu/v1"]) })
    const round = JSON.parse(JSON.stringify(snap))
    expect(round.endpoints.length).toBe(1)
    expect(round.endpoints[0].scope).toBe("https://eu/v1")
  })
})
