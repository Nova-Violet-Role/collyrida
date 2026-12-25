// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { StrideScheduler } from "../src/caliber/cake"

// The stride scheduler is the SFQ half of CAKE: each class carries a pass value,
// the smallest pass is served next, and the served class advances by
// STRIDE_UNIT / weight. That is what turns weights into an ORDER rather than a
// rate.
//
// The reference is `C:/SDC-Perfect/src/Complexdnscrypt/DnsEngine/CakeScheduler.cs`,
// and it does one thing this scheduler does not: an idle class is re-based to the
// current virtual time before it is considered again (`:279`,
// `_pass[tin] = Math.max(_pass[tin], _vtime)`).
//
// Without that re-base a class that goes quiet keeps its stale low pass. When it
// comes back it wins every turn until its pass catches up — a burst that starves
// everything else. That is the defect this file pins.

const TINS = ["interactive", "bulk", "probe"] as const

/** Run `rounds` selections with a fixed availability map, recording the order. */
const schedule = (
  scheduler: StrideScheduler,
  available: Record<string, number>,
  rounds: number,
): string[] => {
  const order: string[] = []
  const counts = { ...available }
  for (let i = 0; i < rounds; i++) {
    const picked = scheduler.next(
      TINS.map((tin) => ({ tin, count: counts[tin] ?? 0 })),
    )
    if (picked === null) break
    order.push(picked)
    counts[picked] = (counts[picked] ?? 0) - 1
  }
  return order
}

describe("the stride scheduler serves the smallest pass", () => {
  test("an empty set selects nothing", () => {
    const scheduler = new StrideScheduler()
    expect(scheduler.next([])).toBeNull()
    expect(scheduler.next(TINS.map((tin) => ({ tin, count: 0 })))).toBeNull()
  })

  test("weights become an order: the heavier class is served more often", () => {
    const scheduler = new StrideScheduler()
    const order = schedule(scheduler, { interactive: 1_000, bulk: 1_000, probe: 1_000 }, 60)
    const counts = { interactive: 0, bulk: 0, probe: 0 }
    for (const tin of order) counts[tin] += 1
    expect(counts.interactive).toBeGreaterThan(counts.bulk)
    expect(counts.bulk).toBeGreaterThan(counts.probe)
  })

  test("the served class advances by STRIDE_UNIT / weight", () => {
    const scheduler = new StrideScheduler()
    scheduler.next([{ tin: "interactive", count: 1 }])
    expect(scheduler.passOf("interactive")).toBe(Math.floor(1_000_000 / 100))
  })

  test("a class that goes idle does not burst when it returns", () => {
    // interactive and bulk alternate; probe is unavailable the whole time.
    const scheduler = new StrideScheduler()
    const order: string[] = []
    const counts: Record<string, number> = { interactive: 100, bulk: 100, probe: 0 }
    for (let i = 0; i < 20; i++) {
      const picked = scheduler.next(TINS.map((tin) => ({ tin, count: counts[tin] ?? 0 })))
      if (picked === null) break
      order.push(picked)
      counts[picked] -= 1
    }
    // Now probe returns. It must be served at most once before the others get a turn.
    const returning: string[] = []
    const live: Record<string, number> = { interactive: 100, bulk: 100, probe: 100 }
    for (let i = 0; i < 6; i++) {
      const picked = scheduler.next(TINS.map((tin) => ({ tin, count: live[tin] ?? 0 })))
      if (picked === null) break
      returning.push(picked)
      live[picked] -= 1
    }
    const probeFirst = returning.slice(0, 3).filter((t) => t === "probe").length
    expect(probeFirst).toBeLessThanOrEqual(1)
  })

  test("a returning class is re-based to the current virtual time", () => {
    const scheduler = new StrideScheduler()
    const counts: Record<string, number> = { interactive: 100, bulk: 100, probe: 0 }
    for (let i = 0; i < 10; i++) {
      scheduler.next(TINS.map((tin) => ({ tin, count: counts[tin] ?? 0 })))
    }
    // While probe is idle its pass is re-based, so it is never left stale at
    // zero — which is what let it burst before the fix.
    expect(scheduler.virtualTime).toBeGreaterThan(0)
    expect(scheduler.passOf("probe")).toBeGreaterThan(0)
    scheduler.next(TINS.map((tin) => ({ tin, count: tin === "probe" ? 1 : 100 })))
    expect(scheduler.passOf("probe")).toBeGreaterThan(0)
  })

  test("declared weights reach the scheduler", () => {
    // The user declared probe heavy. The scheduler must honour it, not the
    // default 100/50/12.
    const scheduler = new StrideScheduler(1_000_000, { interactive: 100, bulk: 50, probe: 300 })
    scheduler.next([{ tin: "probe", count: 1 }])
    expect(scheduler.passOf("probe")).toBe(Math.floor(1_000_000 / 300))
  })
})
