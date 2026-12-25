// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import {
  DEFAULT_CALIBER_CONFIG,
  fairShare,
  StrideScheduler,
  CoDel,
  Governor,
  YeahLaw,
  YEAH,
} from "../src/caliber"

describe("cake fairShare (reference weights 100/50/12)", () => {
  test("splits the sustainable rate by tin weight", () => {
    const cfg = DEFAULT_CALIBER_CONFIG
    const shares = fairShare(
      [
        { id: "a", tin: "interactive" },
        { id: "b", tin: "bulk" },
        { id: "c", tin: "probe" },
      ],
      cfg,
    )
    const total = 100 + 50 + 12
    expect(shares.get("a")?.sustainable).toBe(Math.floor((cfg.sustainableTokensPerMin * 100) / total))
    expect(shares.get("b")?.sustainable).toBe(Math.floor((cfg.sustainableTokensPerMin * 50) / total))
    expect(shares.get("c")?.sustainable).toBe(Math.floor((cfg.sustainableTokensPerMin * 12) / total))
    const sum = [...shares.values()].reduce((acc, s) => acc + s.sustainable, 0)
    expect(sum).toBeLessThanOrEqual(cfg.sustainableTokensPerMin)
  })

  test("equal tins split evenly", () => {
    const shares = fairShare(
      [
        { id: "a", tin: "bulk" },
        { id: "b", tin: "bulk" },
      ],
      DEFAULT_CALIBER_CONFIG,
    )
    expect(shares.get("a")?.sustainable).toBe(shares.get("b")?.sustainable)
  })

  test("empty flows yield an empty map", () => {
    expect(fairShare([], DEFAULT_CALIBER_CONFIG).size).toBe(0)
  })

  test("the shares of any flow mix never sum past the pool", () => {
    // The partition law: concurrency DIVIDES the rate, it never multiplies it.
    // Proved for every weight list whose weights sum to the total —
    // CaliberGovernor.share_sum_le_pool — so this sweeps the mixes rather than
    // pinning one.
    const tins = ["interactive", "bulk", "probe"] as const
    for (const pool of [0, 1, 7, 10, 60_000, 999_983]) {
      const cfg = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: pool, burstAllowanceTokens: pool }
      for (let count = 1; count <= 12; count++) {
        const flows = Array.from({ length: count }, (_, i) => ({ id: `f${i}`, tin: tins[i % 3] }))
        const shares = fairShare(flows, cfg)
        const sustainable = [...shares.values()].reduce((acc, s) => acc + s.sustainable, 0)
        const burst = [...shares.values()].reduce((acc, s) => acc + s.burst, 0)
        expect(sustainable).toBeLessThanOrEqual(pool)
        expect(burst).toBeLessThanOrEqual(pool)
      }
    }
  })
})

describe("stride scheduler (SFQ virtual time)", () => {
  test("serves the eligible tin with the smallest pass", () => {
    const sched = new StrideScheduler()
    const first = sched.next([
      { tin: "interactive", count: 1 },
      { tin: "probe", count: 1 },
    ])
    expect(first).toBe("interactive")
    expect(sched.passOf("interactive")).toBe(10_000) // 1_000_000 / 100
    const second = sched.next([
      { tin: "interactive", count: 1 },
      { tin: "probe", count: 1 },
    ])
    expect(second).toBe("probe") // pass 0 < pass 10000
  })

  test("returns null when nothing is queued", () => {
    expect(new StrideScheduler().next([])).toBeNull()
  })
})

describe("codel early signal", () => {
  test("paces nothing while RTT stays under target", () => {
    const codel = new CoDel(2_000)
    codel.observe(500)
    codel.observe(600)
    expect(codel.paceDelayMs(700)).toBe(0)
  })

  test("paces proportionally to the excess above baseline + target", () => {
    const codel = new CoDel(2_000)
    codel.observe(500)
    expect(codel.paceDelayMs(3_000)).toBe(500)
    expect(codel.paceDelayMs(5_000)).toBe(2_500)
  })

  test("one non-finite sample cannot silence the pacing signal", () => {
    const codel = new CoDel(2_000)
    codel.observe(500)
    codel.observe(Number.NaN) // poison attempt
    expect(codel.minRttMs).toBe(500)
    expect(codel.paceDelayMs(10_000)).toBe(7_500)
    codel.observe(-100) // poison attempt
    expect(codel.minRttMs).toBe(500)
    expect(codel.paceDelayMs(10_000)).toBe(7_500)
    codel.observe(Number.POSITIVE_INFINITY) // not a duration
    expect(codel.minRttMs).toBe(500)
  })

  test("a hostile pace query cannot pace or report a false baseline", () => {
    const codel = new CoDel(2_000)
    codel.observe(500)
    expect(codel.paceDelayMs(Number.NaN)).toBe(0)
    expect(codel.paceDelayMs(-100)).toBe(0)
    expect(codel.paceDelayMs(Number.POSITIVE_INFINITY)).toBe(0)
    expect(codel.minRttMs).toBe(500)
  })
})

describe("yeah faithful port (canonical brain)", () => {
  test("slow start doubles on fast samples until the cap", () => {
    const law = new YeahLaw()
    law.onSample(100) // seed floor/base
    for (let i = 0; i < 4; i++) law.onSample(102)
    expect(law.cwnd).toBe(YEAH.MAX_WINDOW)
    law.onSample(102)
    expect(law.cwnd).toBe(YEAH.MAX_WINDOW)
  })

  test("first competition exits slow start, halves, and counts a congested sample", () => {
    const law = new YeahLaw()
    law.onSample(100)
    law.onSample(300)
    expect(law.state.slowStart).toBe(false)
    expect(law.mode).toBe("competing")
    expect(law.cwnd).toBe(YEAH.MIN_WINDOW)
    expect(law.renoCount).toBe(1)
  })

  const growToEight = (law: YeahLaw) => {
    law.onSample(100) // seed
    for (let i = 0; i < 4; i++) law.onSample(102) // slow start: 1→2→4→8→16
    expect(law.cwnd).toBe(YEAH.MAX_WINDOW)
    law.onSample(500) // first competition exits slow start, halves to 8
    expect(law.cwnd).toBe(8)
  }

  test("precautionary shed reduces before any loss", () => {
    const law = new YeahLaw()
    growToEight(law)
    // Big backlog: q = delay·(cwnd/rtt) > qThreshold → shed min(q, cwnd>>3).
    law.onSample(500)
    expect(law.cwnd).toBe(7)
    expect(law.mode).toBe("competing")
  })

  test("a congested sample below the shed divisor still reduces the window", () => {
    // `cwnd >> 3` is zero for every window under 8, so the shed branch used to
    // increment renoCount and flip the mode while removing nothing — the flow
    // stayed at its rate through congestion. The branch must always shed at
    // least one window unit (proved: YeahWindow.shedAmt_pos, YeahWindow.shed_shrinks).
    const law = new YeahLaw()
    growToEight(law) // ends at 8
    law.onSample(500) // shed: 8 → 7
    expect(law.cwnd).toBe(7)
    law.onSample(500) // shed again, now below the divisor
    expect(law.cwnd).toBeLessThan(7)
  })

  test("gentle loss clamps cwnd to the backlog between half and full", () => {
    const law = new YeahLaw()
    growToEight(law)
    law.onLoss("rate-limit")
    // qPackets at the exit sample is computed with the pre-halve window
    // (≈12.67) → clamp(12, lo=4, hi=8) = 8 (faithful to the reference).
    expect(law.cwnd).toBe(8)
    expect(law.renoCount).toBe(0)
    expect(law.mode).toBe("competing")
  })

  test("proven contention (renoCount > RHO) halves fully on loss", () => {
    const law = new YeahLaw()
    growToEight(law)
    // Sustained congestion drives renoCount past RHO. The window now sheds on
    // every one of those samples (it used to stall at 7), so the assertion names
    // the rule — a full halve floored at MIN — instead of a frozen number that
    // only held while the shed was inert.
    for (let i = 0; i < YEAH.RHO; i++) law.onSample(500)
    expect(law.renoCount).toBeGreaterThan(YEAH.RHO)
    const before = law.cwnd
    law.onLoss("overload")
    expect(law.cwnd).toBe(Math.max(Math.floor(before / 2), YEAH.MIN_WINDOW))
  })

  test("failover collapses to MIN and re-learns", () => {
    const law = new YeahLaw()
    growToEight(law)
    law.onFailover()
    expect(law.cwnd).toBe(YEAH.MIN_WINDOW)
    expect(law.state.slowStart).toBe(true)
    expect(law.rttBaseFloorMs).toBe(0)
  })

  test("rateFor maps the window to a share without touching caps", () => {
    const law = new YeahLaw()
    law.onSample(100)
    for (let i = 0; i < 4; i++) law.onSample(102)
    expect(law.cwnd).toBe(YEAH.MAX_WINDOW)
    expect(law.rateFor(60_000)).toBe(60_000)
    law.onFailover()
    expect(law.rateFor(60_000)).toBe(Math.floor(60_000 / YEAH.MAX_WINDOW))
  })
})

describe("governor token bucket", () => {
  const SCOPE = "https://api.example.com/v1"
  const cfg = { ...DEFAULT_CALIBER_CONFIG, burstAllowanceTokens: 1_000, sustainableTokensPerMin: 60_000 }

  test("a drained bucket paces even when CoDel is clean", () => {
    const governor = new Governor(cfg, () => 0)
    expect(governor.paceDelayMs(SCOPE, "bulk", 3_000)).toBe(10_000)
  })

  test("a share that floors to zero tokens still paces instead of running unlimited", () => {
    // One bulk flow over a 10 tokens/min pool gives a share of 10. The window
    // multiplier at cwnd 1 makes rateFor return floor(10/16) = 0, so the bucket
    // can never refill: a drained bucket would report no deficit and the flow
    // would send without limit. A zero rate must pace at the cap, never vanish.
    const governor = new Governor(
      { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 10, burstAllowanceTokens: 100 },
      () => 0,
    )
    expect(governor.paceDelayMs(SCOPE, "bulk", 200)).toBeGreaterThan(0)
  })

  test("a burst debt is floored, so a quiet flow recovers", () => {
    // The debt is deliberately allowed to go negative — that IS the
    // backpressure — but an unbounded debt is never repaid: the probe measured a
    // 20-request burst at a low share never recovering in 1000 simulated
    // minutes. The debt is floored at what the pace cap can repay, so history
    // older than the cap cannot keep the flow throttled.
    // Proved: CaliberGovernor.recovery_bounded, CaliberGovernor.deficit_le_cap.
    let now = 0
    const governor = new Governor(
      { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 10, burstAllowanceTokens: 100 },
      () => now,
    )
    for (let i = 0; i < 20; i++) governor.paceDelayMs(SCOPE, "bulk", 50, "flow-a")
    // An hour of quiet repays any debt the cap allows.
    now += 60 * 60_000
    expect(governor.paceDelayMs(SCOPE, "bulk", 50, "flow-a")).toBe(0)
  })

  test("a full bucket with a clean CoDel does not pace", () => {
    const governor = new Governor({ ...cfg, burstAllowanceTokens: 100_000 }, () => 0)
    expect(governor.paceDelayMs(SCOPE, "bulk", 1_000)).toBe(0)
  })

  test("a settled turn is charged exactly what the provider billed", () => {
    // The request estimate goes in before the send; the provider's own bill
    // comes back after it. The flow must end charged the BILL, not the
    // estimate: on the live probe the estimate was 52 tokens against a billed
    // 604, so the governor was pacing a pipe it thought was nearly empty.
    const governor = new Governor({ ...cfg, burstAllowanceTokens: 0 }, () => 0)
    governor.paceDelayMs(SCOPE, "bulk", 52, "flow-a")
    governor.settle(SCOPE, "flow-a", 604)
    expect(governor.stats(SCOPE)?.chargedTokens).toBe(604)
  })

  test("a settled turn cannot be settled twice", () => {
    // Two seams can see the same turn: the fetch seam knows the request
    // estimate, the model seam knows the bill. The settlement is what makes
    // them agree, and it must land on the bill once, not twice.
    const governor = new Governor({ ...cfg, burstAllowanceTokens: 0 }, () => 0)
    governor.paceDelayMs(SCOPE, "bulk", 52, "flow-a")
    governor.settle(SCOPE, "flow-a", 604)
    governor.settle(SCOPE, "flow-a", 604)
    expect(governor.stats(SCOPE)?.chargedTokens).toBe(604)
  })

  test("the window scales the deficit delay", () => {
    const slow = new Governor({ ...cfg, burstAllowanceTokens: 0 }, () => 0)
    const fast = new Governor({ ...cfg, burstAllowanceTokens: 0 }, () => 0)
    for (let i = 0; i < 6; i++) fast.observe(SCOPE, 100)
    expect(fast.windowOf(SCOPE)).toBe(YEAH.MAX_WINDOW)
    expect(slow.paceDelayMs(SCOPE, "bulk", 1_000)).toBe(10_000)
    expect(fast.paceDelayMs(SCOPE, "bulk", 1_000)).toBe(1_000)
  })

  test("the bucket refills over time", () => {
    let t = 0
    const governor = new Governor(cfg, () => t)
    expect(governor.paceDelayMs(SCOPE, "bulk", 3_000)).toBe(10_000)
    // The debt is floored at what the cap can repay, so a full repayment now
    // takes the cap's worth of refill rather than the raw overspend. Five
    // seconds is a partial repayment at this rate: still waiting, but less.
    t += 5_000
    const after = governor.paceDelayMs(SCOPE, "bulk", 0)
    expect(after).toBeGreaterThan(0)
    expect(after).toBeLessThan(10_000)
  })

  test("an interactive request still drains the bucket", () => {
    const governor = new Governor({ ...cfg, interactiveNeverPaced: true }, () => 0)
    expect(governor.paceDelayMs(SCOPE, "interactive", 3_000)).toBe(0)
    expect(governor.paceDelayMs(SCOPE, "bulk", 0)).toBe(10_000)
  })
})

describe("governor flows", () => {
  const SCOPE = "https://api.example.com/v1"
  const cfg = { ...DEFAULT_CALIBER_CONFIG, burstAllowanceTokens: 0, sustainableTokensPerMin: 60_000 }

  const saturated = (now: () => number) => {
    const governor = new Governor(cfg, now)
    for (let i = 0; i < 6; i++) governor.observe(SCOPE, 100)
    return governor
  }

  test("two flows on one scope each pace twice as long as one flow", () => {
    const alone = saturated(() => 0)
    const shared = saturated(() => 0)
    expect(alone.paceDelayMs(SCOPE, "bulk", 1_000, "a")).toBe(1_000)
    // The first call of a new flow sees only itself; once both are live the
    // rate splits and the same deficit takes twice as long.
    expect(shared.paceDelayMs(SCOPE, "bulk", 1_000, "a")).toBe(1_000)
    expect(shared.paceDelayMs(SCOPE, "bulk", 1_000, "b")).toBe(2_000)
    expect(shared.paceDelayMs(SCOPE, "bulk", 1_000, "a")).toBe(4_000)
  })

  test("a quiet flow stops taking a share", () => {
    let t = 0
    const governor = saturated(() => t)
    expect(governor.paceDelayMs(SCOPE, "bulk", 1_000, "a")).toBe(1_000)
    expect(governor.paceDelayMs(SCOPE, "bulk", 1_000, "b")).toBe(2_000)
    t += 61_000
    expect(governor.paceDelayMs(SCOPE, "bulk", 1_000, "a")).toBe(1_000)
  })

  test("an interactive flow is exempt from the delay but still takes its share", () => {
    const governor = saturated(() => 0)
    expect(governor.paceDelayMs(SCOPE, "interactive", 1_000, "user")).toBe(0)
    // interactive weight 100 against bulk 50: the bulk flow gets a third of
    // the rate, so its own deficit takes three times as long as alone.
    expect(governor.paceDelayMs(SCOPE, "bulk", 1_000, "job")).toBe(3_000)
    // the delay covers the accumulated deficit, not just this request
    expect(governor.paceDelayMs(SCOPE, "bulk", 1_000, "job")).toBe(6_000)
  })
})

describe("governor stats", () => {
  const SCOPE = "https://api.example.com/v1"

  test("stats report cwnd, mode, rtt and flow rate per scope", () => {
    const governor = new Governor(DEFAULT_CALIBER_CONFIG)
    governor.observe(SCOPE, 100)
    for (let i = 0; i < 4; i++) governor.observe(SCOPE, 102)
    const s = governor.stats(SCOPE)
    expect(s?.cwnd).toBe(YEAH.MAX_WINDOW)
    expect(s?.mode).toBe("slow-start")
    expect(s?.lastRttMs).toBe(102)
    expect(s?.pacedCount).toBe(0)
    expect(s?.lossCount).toBe(0)
    expect(s?.flowRatePerMin).toBe(DEFAULT_CALIBER_CONFIG.sustainableTokensPerMin)
  })

  test("pace increments pacedCount only on a positive delay", () => {
    const governor = new Governor(DEFAULT_CALIBER_CONFIG)
    governor.observe(SCOPE, 500)
    expect(governor.paceDelayMs(SCOPE, "bulk")).toBe(0)
    expect(governor.stats(SCOPE)?.pacedCount).toBe(0)
    governor.observe(SCOPE, 3_000)
    expect(governor.paceDelayMs(SCOPE, "bulk")).toBeGreaterThan(0)
    expect(governor.stats(SCOPE)?.pacedCount).toBe(1)
  })

  test("onLoss increments lossCount", () => {
    const governor = new Governor(DEFAULT_CALIBER_CONFIG)
    governor.observe(SCOPE, 100)
    governor.onLoss(SCOPE, "rate-limit")
    expect(governor.stats(SCOPE)?.lossCount).toBe(1)
  })

  test("scopes lists only scopes with entries; unknown scope stats are undefined", () => {
    const governor = new Governor(DEFAULT_CALIBER_CONFIG)
    governor.observe(SCOPE, 100)
    expect(governor.scopes()).toEqual([SCOPE])
    expect(governor.stats("https://other.example.com/v1")).toBeUndefined()
  })

  test("flow rate follows the window after failover", () => {
    const governor = new Governor(DEFAULT_CALIBER_CONFIG)
    governor.observe(SCOPE, 100)
    for (let i = 0; i < 4; i++) governor.observe(SCOPE, 102)
    governor.onLoss(SCOPE, "overload")
    governor.onLoss(SCOPE, "overload")
    const s = governor.stats(SCOPE)
    expect(s?.cwnd).toBeLessThan(YEAH.MAX_WINDOW)
    expect(s?.flowRatePerMin).toBe(
      Math.floor((DEFAULT_CALIBER_CONFIG.sustainableTokensPerMin * (s?.cwnd ?? 0)) / YEAH.MAX_WINDOW),
    )
  })

  test("interactive tins are never paced when interactiveNeverPaced", () => {
    const governor = new Governor({ ...DEFAULT_CALIBER_CONFIG, interactiveNeverPaced: true })
    governor.observe(SCOPE, 500)
    governor.observe(SCOPE, 3_000)
    expect(governor.paceDelayMs(SCOPE, "bulk")).toBeGreaterThan(0)
    expect(governor.paceDelayMs(SCOPE, "interactive")).toBe(0)
    expect(governor.stats(SCOPE)?.pacedCount).toBe(1)
  })

  test("interactive tins pace when interactiveNeverPaced is false", () => {
    const governor = new Governor({ ...DEFAULT_CALIBER_CONFIG, interactiveNeverPaced: false })
    governor.observe(SCOPE, 500)
    governor.observe(SCOPE, 3_000)
    expect(governor.paceDelayMs(SCOPE, "interactive")).toBeGreaterThan(0)
  })
})
