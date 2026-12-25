// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { Governor } from "./governor.ts"
import type { CaliberConfig, CaliberStats, LossSignal, Tin } from "./types.ts"

/** The pace ceiling, mirrored from the governor. */
const MAX_PACE_MS = 10_000

interface RootBucket {
  tokens: number
  lastRefillMs: number
}

/** The root bucket as an operator sees it: tokens, burst, rate, governed scopes. */
export interface ClusterState {
  readonly tokens: number
  readonly burst: number
  readonly ratePerMin: number
  readonly scopes: string[]
}

/**
 * One ceiling over many endpoints.
 *
 * A `Governor` keeps a bucket per scope. That is correct for a single endpoint
 * and wrong for a fleet: N endpoints each believe they may spend the full
 * sustainable rate, so the total is N times the budget, the same multiplication
 * error the flow queue fixed one level down, one level up.
 *
 * The cluster adds a ROOT bucket that every endpoint charges. A scope still has
 * its own window and its own flow shares; the root decides when the whole fleet
 * has spent the budget. The delay a scope observes is the larger of its own
 * deficit and the root's, capped, so no scope can leave while the root says
 * wait. Proved in proofs/QueueStride.lean: `clusterDelay_ge_root` (the
 * root's verdict is never dropped) and `clusterDelay_le` (the cap holds).
 *
 * The root lives in one process. For traffic arriving from many processes, use
 * the static split instead: `Cluster.split` gives each process a slice that
 * cannot exceed the whole, proved by `QueueStride.split_sum_le_global`. A coordinated
 * cross-process budget needs a shared clock and is deliberately not attempted
 * here, a split that is safe without coordination beats a budget that is wrong
 * when the network partitions.
 */
export class Cluster {
  private readonly governor: Governor
  private readonly root: RootBucket

  constructor(
    private readonly cfg: CaliberConfig,
    private readonly now: () => number = Date.now,
  ) {
    this.governor = new Governor(cfg, now)
    this.root = { tokens: cfg.burstAllowanceTokens, lastRefillMs: this.now() }
  }

  /** The root's rate, floored at one token per minute so the deficit is never a no-op. */
  private ratePerMs(): number {
    return Math.max(1, this.cfg.sustainableTokensPerMin) / 60_000
  }

  /**
   * Charge the root and report how long it wants to wait.
   *
   * The debt is floored at what the pace cap can repay, exactly as the per-flow
   * bucket is, so a burst cannot hold the fleet at the cap forever.
   */
  private chargeRoot(costTokens: number): number {
    const rate = this.ratePerMs()
    const now = this.now()
    this.root.tokens = Math.min(
      this.cfg.burstAllowanceTokens,
      this.root.tokens + Math.max(0, now - this.root.lastRefillMs) * rate,
    )
    this.root.lastRefillMs = now
    const debtFloor = -MAX_PACE_MS * rate
    this.root.tokens = Math.max(debtFloor, this.root.tokens - Math.max(0, costTokens))
    return this.root.tokens < 0 ? Math.floor(-this.root.tokens / rate) : 0
  }

  /**
   * The delay this send must observe: the scope's own verdict and the root's,
   * whichever is larger, capped. Both are enforced; neither is dropped.
   */
  delayMs(scope: string, tin: Tin, costTokens = 0, flow = ""): number {
    const scopeDeficit = this.governor.paceDelayMs(scope, tin, costTokens, flow)
    const rootDeficit = this.chargeRoot(costTokens)
    return Math.min(MAX_PACE_MS, Math.max(scopeDeficit, rootDeficit))
  }

  observe(scope: string, rttMs: number): void {
    this.governor.observe(scope, rttMs)
  }

  onLoss(scope: string, kind: LossSignal): void {
    this.governor.onLoss(scope, kind)
  }

  windowOf(scope: string): number {
    return this.governor.windowOf(scope)
  }

  /**
   * The per-scope stats this cluster holds.
   *
   * The report must read from the governor that actually measured the traffic,
   * and that is this one, not the Effect service, which is a separate instance
   * and would report zeros for scopes it never saw. Exposing it here is what
   * makes the aggregate view honest.
   */
  statsOf(scope: string): CaliberStats | undefined {
    return this.governor.stats(scope)
  }

  /** The root state, for an operator who needs to see the ceiling without logs. */
  state(): ClusterState {
    return {
      tokens: this.root.tokens,
      burst: this.cfg.burstAllowanceTokens,
      ratePerMin: Math.max(1, this.cfg.sustainableTokensPerMin),
      scopes: this.governor.scopes(),
    }
  }

  /**
   * The coordination-free split for many processes: each scope gets its weight's
   * share of the global budget and never more. The slices cannot sum past the
   * whole, so N processes do not buy N times the budget.
   */
  static split(globalPerMin: number, weights: readonly number[]): number[] {
    // Weights are clamped as `weightOf` clamps them: a negative or
    // non-finite declaration counts as zero. Unclamped, weights [100, -50]
    // summed to 50 and handed the first slice 120_000 of a 60_000 budget,
    // a slice larger than the whole (fragment-4 probe, 2026-12-25).
    const clamped = weights.map((w) => (Number.isFinite(w) ? Math.max(0, w) : 0))
    const total = clamped.reduce((sum, w) => sum + w, 0)
    if (total <= 0) return []
    return clamped.map((w) => Math.floor((globalPerMin * w) / total))
  }
}
