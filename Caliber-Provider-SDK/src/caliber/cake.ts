// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { CaliberConfig, CaliberDepths, CaliberWeights, Tin } from "./types.ts"
import { TIN_MAX_DEPTH, TIN_WEIGHT } from "./types.ts"

/** One flow asking for a share: an id, its traffic class, and when it was last seen. */
export interface Flow {
  readonly id: string
  readonly tin: Tin
  /** When this flow was last seen. Used to decide which flows a class serves
   * when it is at its depth: the oldest keep their share, the newest shed. */
  readonly ageMs?: number
}

/** One flow slice of the pool: its sustainable rate and its burst, by weight. */
export interface FlowShare {
  readonly sustainable: number
  readonly burst: number
}

/**
 * A class's weight, declared or default, clamped at zero.
 *
 * A negative declaration is a zero declaration, never a negative budget.
 * Proved: `BucketShare.weightClamp_nonpos`, `BucketShare.weightClamp_int`.
 */
export function weightOf(tin: Tin, weights?: CaliberWeights): number {
  const declared = weights?.[tin]
  const raw = declared === undefined ? TIN_WEIGHT[tin] : declared
  return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0
}

/**
 * A class's depth, declared or default, floored at zero.
 *
 * A negative declaration is a zero declaration, bounded and dead, never an
 * unbounded one. The clamp is `BucketShare.weightClamp_nonpos`.
 */
export function depthOf(tin: Tin, depths?: CaliberDepths): number {
  const declared = depths?.[tin]
  const raw = declared === undefined ? TIN_MAX_DEPTH[tin] : declared
  return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0
}

/**
 * One flow's share of a pool, with the zero divisor guarded.
 *
 * A zero total yields a zero share, bounded and dead, never `NaN`. Lean's
 * natural division answers zero by definition; JavaScript does not, so the guard
 * is written here rather than inherited. Proved: `BucketShare.shareOf_zero_total`.
 */
export function shareOf(pool: number, weight: number, total: number): number {
  if (total === 0) return 0
  return Math.floor((pool * weight) / total)
}

/**
 * The flows a class actually serves, oldest first.
 *
 * This is the depth rule, and it is the reference's own operation:
 * `CakeScheduler.cs:385` drops an item whose class is still over its limit after
 * dequeueing. Here the item is a flow, so a class serves at most `depthOf` of
 * its flows, the OLDEST, because a user's established flow must not be evicted
 * by their own burst.
 * Proved: `BucketShare.served_le_depth` (depth zero serves none).
 */
export function servedFlows(flows: readonly Flow[], depths?: CaliberDepths): Flow[] {
  const byClass = new Map<Tin, Flow[]>()
  for (const f of flows) {
    const list = byClass.get(f.tin)
    if (list) list.push(f)
    else byClass.set(f.tin, [f])
  }
  const served: Flow[] = []
  for (const [tin, list] of byClass) {
    const oldestFirst = [...list].sort((a, b) => (b.ageMs ?? 0) - (a.ageMs ?? 0))
    served.push(...oldestFirst.slice(0, depthOf(tin, depths)))
  }
  return served
}

/**
 * CAKE-style fair share (reference: CakeScheduler.cs): the sustainable rate
 * and the burst allowance are split across the flows a class actually serves, by
 * class weight. Interactive flows get the largest share by default; probe flows
 * the smallest.
 *
 * Two things are the user's when they declare them: the weights, and how deep
 * each class may go. A flow beyond its class's depth is SHED, it gets no share
 * and no burst, and the rate floor turns that into a hard defer rather than a
 * stall. Declaring weights also makes a zero total reachable, so the divisor is
 * guarded and every share stays finite.
 * Proved: `BucketShare.shares_sum_le_pool`.
 */
export function fairShare(
  flows: readonly Flow[],
  cfg: CaliberConfig,
  weights?: CaliberWeights,
  depths?: CaliberDepths,
): Map<string, FlowShare> {
  const out = new Map<string, FlowShare>()
  if (flows.length === 0) return out
  const serving = servedFlows(flows, depths)
  const total = serving.reduce((sum, f) => sum + weightOf(f.tin, weights), 0)
  for (const f of serving) {
    const w = weightOf(f.tin, weights)
    out.set(f.id, {
      sustainable: shareOf(cfg.sustainableTokensPerMin, w, total),
      burst: shareOf(cfg.burstAllowanceTokens, w, total),
    })
  }
  return out
}

/**
 * SFQ stride / virtual-time scheduler (reference: CakeScheduler.cs STRIDE
 * logic): each tin carries a pass value; the tin with the smallest pass is
 * served next, then its pass advances by STRIDE_UNIT / weight. Deterministic
 * and unit-testable.
 *
 * Two rules the reference states and this port had neither:
 *
 *   * an IDLE tin is RE-BASED to the current virtual time before it is
 *     considered again (`CakeScheduler.cs:279`). Without it a tin that went
 *     quiet keeps its stale low pass and wins every turn until it catches up,
 *     a burst that starves everything else;
 *   * the stride divisor is the DECLARED weight, floored at one, so a zero or
 *     negative declaration starves its class instead of dividing by zero.
 *
 * Proved in `proofs/QueueStride.lean`: `rebase_ge_vtime`,
 * `rebase_lifts_stale`, `rebase_leaves_ahead`, `stride_pos`,
 * `stride_antitone`.
 */
export class StrideScheduler {
  private pass: Record<Tin, number> = { interactive: 0, bulk: 0, probe: 0 }
  private vtime = 0

  constructor(
    private readonly unit = 1_000_000,
    private readonly weights?: CaliberWeights,
  ) {}

  private strideOf(tin: Tin): number {
    const weight = Math.max(1, weightOf(tin, this.weights))
    return Math.floor(this.unit / weight)
  }

  next(tins: readonly { tin: Tin; count: number }[]): Tin | null {
    // An idle class is re-based before it is considered: it owes nothing for the
    // time it was away, so it cannot burst when it returns.
    for (const t of tins) {
      if (t.count <= 0) this.pass[t.tin] = Math.max(this.pass[t.tin], this.vtime)
    }
    const eligible = tins.filter((t) => t.count > 0)
    if (eligible.length === 0) return null
    const winner = eligible.reduce((a, b) => (this.pass[a.tin] <= this.pass[b.tin] ? a : b))
    this.vtime = Math.max(this.vtime, this.pass[winner.tin])
    this.pass[winner.tin] += this.strideOf(winner.tin)
    return winner.tin
  }

  get virtualTime(): number {
    return this.vtime
  }

  passOf(tin: Tin): number {
    return this.pass[tin]
  }
}
