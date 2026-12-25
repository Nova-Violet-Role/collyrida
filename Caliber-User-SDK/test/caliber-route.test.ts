// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { EndpointPool } from "../src/caliber/pool"

// Route: the user chooses which endpoint carries a flow.
//
// `pick()` returns the first healthy endpoint in declared order, so a user has no
// say in where a flow goes. This adds one: a per-flow preference.
//
// The law is narrow, and it is what keeps the pool's safety intact:
//
//   * a preference is a TIE-BREAK inside the healthy set, never an override of
//     demotion. The user chooses which of their working endpoints carries a flow;
//     the pool keeps deciding what is working;
//   * a preference the pool cannot honour is ignored, not an error — the pool's
//     own law is "always yield a place to send", and a typo must not break it.
//
// Reference: `pool.ts:81-86` computes `healthy` first and only falls back to the
// whole pool when that set is empty. `CaliberPool.pick_mem` and `pick_exists` are
// the properties this must not disturb.

const pool = (ids: string[]) => new EndpointPool(ids, { failuresToDemote: 1, cooldownMs: 60_000, now: () => 0 })

describe("the user chooses which endpoint carries a flow", () => {
  test("without a preference the declared order still decides", () => {
    const p = pool(["eu-1", "eu-2", "us-1"])
    expect(p.pick()).toBe("eu-1")
  })

  test("a preference is honoured when that endpoint is healthy", () => {
    const p = pool(["eu-1", "eu-2", "us-1"])
    expect(p.pick("us-1")).toBe("us-1")
    expect(p.pick("eu-2")).toBe("eu-2")
  })

  test("a preference for a demoted endpoint does not override the demotion", () => {
    const p = pool(["eu-1", "eu-2", "us-1"])
    p.reportLoss("us-1") // failuresToDemote = 1, so us-1 is out
    expect(p.pick("us-1")).toBe("eu-1")
  })

  test("a preference the pool does not hold is ignored, not an error", () => {
    const p = pool(["eu-1", "eu-2"])
    expect(p.pick("nowhere")).toBe("eu-1")
  })

  test("an empty pool still yields nothing, preference or not", () => {
    const p = pool([])
    expect(p.pick()).toBeUndefined()
    expect(p.pick("eu-1")).toBeUndefined()
  })

  test("the chosen endpoint is always one of the pool's", () => {
    const p = pool(["eu-1", "eu-2", "us-1"])
    for (const pref of ["eu-1", "eu-2", "us-1", "nowhere", undefined]) {
      expect(["eu-1", "eu-2", "us-1"]).toContain(p.pick(pref))
    }
  })

  test("the last healthy endpoint survives a preference for another", () => {
    const p = pool(["eu-1", "eu-2"])
    p.reportLoss("eu-2")
    expect(p.pick("eu-2")).toBe("eu-1")
    p.reportLoss("eu-1")
    // Both demoted: the pool falls back to the whole order rather than nothing.
    expect(p.pick("eu-1")).toBeDefined()
  })

  test("a preference does not change the health accounting", () => {
    const p = pool(["eu-1", "eu-2"])
    p.reportLoss("eu-2")
    const before = p.state()
    p.pick("eu-2")
    expect(p.state()).toEqual(before)
  })
})
