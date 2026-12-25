// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { fairShare } from "../src/caliber/cake"
import { TIN_MAX_DEPTH, DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"
import type { CaliberConfig, CaliberDepths } from "../src/caliber/types"

// The law: the user declares how deep each class may go.
//
// The reference is `C:/SDC-Perfect/src/Complexdnscrypt/DnsEngine/CakeScheduler.cs`:
// `TIN_MAX_DEPTH = { 4, 8, 16 }` per class, and at `:385` — after dequeuing, if the
// class's remaining depth still exceeds its limit, the item is DROPPED rather than
// served. A shed, not a delay.
//
// Our engine paces flows rather than queueing probes, so the mapping is: a class
// may hold at most `depth` flows that receive a share. Flows beyond the depth are
// not served — the rate floor then turns that into a hard defer rather than a
// stall. The OLDEST flows keep their share; a fresh burst must not evict the
// session it was supposed to leave alone.

const cfg: CaliberConfig = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 120_000, burstAllowanceTokens: 40_000 }

/** A class with `n` flows, each older than the next. */
const flowsOf = (tin: "interactive" | "bulk" | "probe", n: number, ageBase = 1000) =>
  Array.from({ length: n }, (_, i) => ({
    id: `${tin}-${i}`,
    tin,
    ageMs: ageBase - i,
  }))

const served = (shares: Map<string, { sustainable: number }>): string[] =>
  [...shares.entries()].filter(([, s]) => s.sustainable > 0).map(([id]) => id)

describe("the class depth is the user's to declare", () => {
  test("without a declaration the depths are the reference's 4 / 8 / 16", () => {
    expect(TIN_MAX_DEPTH.interactive).toBe(4)
    expect(TIN_MAX_DEPTH.bulk).toBe(8)
    expect(TIN_MAX_DEPTH.probe).toBe(16)
  })

  test("a class beyond its depth serves only its oldest flows", () => {
    const flows = flowsOf("bulk", 12)
    const shares = fairShare(flows, cfg)
    const servedIds = served(shares)
    expect(servedIds.length).toBe(TIN_MAX_DEPTH.bulk)
    // The oldest eight survive: bulk-0 is the oldest.
    for (let i = 0; i < TIN_MAX_DEPTH.bulk; i++) expect(servedIds).toContain(`bulk-${i}`)
    for (let i = TIN_MAX_DEPTH.bulk; i < 12; i++) expect(servedIds).not.toContain(`bulk-${i}`)
  })

  test("a class within its depth serves every flow", () => {
    const flows = flowsOf("probe", 5)
    expect(served(fairShare(flows, cfg)).length).toBe(5)
  })

  test("a declared depth overrides the default", () => {
    const flows = flowsOf("bulk", 12)
    const declared: CaliberDepths = { bulk: 3 }
    expect(served(fairShare(flows, cfg, undefined, declared)).length).toBe(3)
  })

  test("a declared depth larger than the default admits more flows", () => {
    const flows = flowsOf("interactive", 10)
    const declared: CaliberDepths = { interactive: 10 }
    expect(served(fairShare(flows, cfg, undefined, declared)).length).toBe(10)
    // The default would have capped it at 4.
    expect(served(fairShare(flows, cfg)).length).toBe(4)
  })

  test("a negative declared depth is treated as zero, never as unbounded", () => {
    const flows = flowsOf("bulk", 3)
    const declared: CaliberDepths = { bulk: -5 }
    expect(served(fairShare(flows, cfg, undefined, declared)).length).toBe(0)
  })

  test("the served flows still partition the pool", () => {
    const flows = [...flowsOf("interactive", 6, 9000), ...flowsOf("bulk", 12, 5000), ...flowsOf("probe", 20, 1000)]
    const shares = fairShare(flows, cfg)
    const total = [...shares.values()].reduce((sum, s) => sum + s.sustainable, 0)
    expect(total).toBeLessThanOrEqual(cfg.sustainableTokensPerMin)
    expect([...shares.values()].every((s) => Number.isFinite(s.sustainable))).toBe(true)
  })

  test("a shed flow gets no share and no burst at all", () => {
    // Shed means absent, not zero-with-an-entry: the governor already reads an
    // absent flow as { sustainable: 0, burst: 0 }, so absence is the honest shape.
    const flows = flowsOf("bulk", 12)
    const shares = fairShare(flows, cfg)
    expect(shares.has("bulk-11")).toBe(false)
    expect(shares.size).toBe(TIN_MAX_DEPTH.bulk)
  })
})
