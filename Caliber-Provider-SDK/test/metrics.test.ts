// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Cluster } from "../src/caliber/cluster"
import { EndpointPool } from "../src/caliber/pool"
import { snapshot } from "../src/caliber/report"
import { renderPrometheus } from "../src/caliber/metrics"

const cfg = {
  sustainableTokensPerMin: 60_000,
  burstAllowanceTokens: 10_000,
  targetLatencyMs: 2_000,
  codelSigmaMultiple: 3,
  toolSizing: false,
  interactiveNeverPaced: true,
}

describe("metrics: a scrapeable export", () => {
  test("renders the OpenMetrics text shape a scraper expects", async () => {
    const cluster = new Cluster(cfg, () => 0)
    cluster.delayMs("https://eu/v1", "bulk", 5_000, "fa")
    const snap = await snapshot({ cluster, pool: new EndpointPool(["https://eu/v1"]) })
    const text = renderPrometheus(snap)

    // Every metric carries a HELP and a TYPE line before its samples.
    expect(text).toContain("# HELP caliber_root_tokens")
    expect(text).toContain("# TYPE caliber_root_tokens gauge")
    expect(text).toContain("# TYPE caliber_endpoint_window gauge")
    expect(text).toContain("# TYPE caliber_endpoint_losses counter")
    expect(text).toContain("# TYPE caliber_endpoint_healthy gauge")
    // The sample carries the scope as a label, so a scraper can group by endpoint.
    expect(text).toMatch(/caliber_endpoint_window\{scope="https:\/\/eu\/v1"\} \d+/)
    // It ends with the OpenMetrics terminator.
    expect(text.trimEnd().endsWith("# EOF")).toBe(true)
  })

  test("an absent measurement is omitted, never rendered as a fake zero", async () => {
    // Proved: CaliberReport.absent_is_not_zero. A metric line with a zero says
    // the fleet is empty; an omitted line says nothing was measured. A scraper
    // must not be handed the first when the truth is the second.
    const snap = await snapshot({ pool: new EndpointPool(["https://a"]) })
    const text = renderPrometheus(snap)
    expect(text).not.toContain("caliber_root_tokens 0")
    expect(text).not.toContain("caliber_endpoint_window{scope=\"https://a\"}")
    // But the presence gauge still reports the endpoint exists.
    expect(text).toContain('caliber_endpoint_healthy{scope="https://a"} 1')
  })

  test("the healthy gauge reflects demotion", async () => {
    const pool = new EndpointPool(["https://eu/v1", "https://us/v1"], { failuresToDemote: 1 })
    pool.reportLoss("https://eu/v1")
    const text = renderPrometheus(await snapshot({ pool }))
    expect(text).toContain('caliber_endpoint_healthy{scope="https://eu/v1"} 0')
    expect(text).toContain('caliber_endpoint_healthy{scope="https://us/v1"} 1')
  })

  test("an empty report renders the header and the terminator only", async () => {
    const text = renderPrometheus(await snapshot({}))
    expect(text).not.toContain("caliber_root_tokens ")
    expect(text.trimEnd().endsWith("# EOF")).toBe(true)
  })

  test("the text is UTF-8 with LF endings and no CR", async () => {
    const cluster = new Cluster(cfg, () => 0)
    cluster.delayMs("https://eu/v1", "bulk", 1_000, "f")
    const text = renderPrometheus(await snapshot({ cluster }))
    expect(text.includes("\r")).toBe(false)
    expect(text.endsWith("\n")).toBe(true)
  })
})
