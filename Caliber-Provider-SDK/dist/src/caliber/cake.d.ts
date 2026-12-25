import type { CaliberConfig, CaliberDepths, CaliberWeights, Tin } from "./types.ts";
/** One flow asking for a share: an id, its traffic class, and when it was last seen. */
export interface Flow {
    readonly id: string;
    readonly tin: Tin;
    /** When this flow was last seen. Used to decide which flows a class serves
     * when it is at its depth: the oldest keep their share, the newest shed. */
    readonly ageMs?: number;
}
/** One flow slice of the pool: its sustainable rate and its burst, by weight. */
export interface FlowShare {
    readonly sustainable: number;
    readonly burst: number;
}
/**
 * A class's weight, declared or default, clamped at zero.
 *
 * A negative declaration is a zero declaration, never a negative budget.
 * Proved: `BucketShare.weightClamp_nonpos`, `BucketShare.weightClamp_int`.
 */
export declare function weightOf(tin: Tin, weights?: CaliberWeights): number;
/**
 * A class's depth, declared or default, floored at zero.
 *
 * A negative declaration is a zero declaration, bounded and dead, never an
 * unbounded one. The clamp is `BucketShare.weightClamp_nonpos`.
 */
export declare function depthOf(tin: Tin, depths?: CaliberDepths): number;
/**
 * One flow's share of a pool, with the zero divisor guarded.
 *
 * A zero total yields a zero share, bounded and dead, never `NaN`. Lean's
 * natural division answers zero by definition; JavaScript does not, so the guard
 * is written here rather than inherited. Proved: `BucketShare.shareOf_zero_total`.
 */
export declare function shareOf(pool: number, weight: number, total: number): number;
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
export declare function servedFlows(flows: readonly Flow[], depths?: CaliberDepths): Flow[];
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
export declare function fairShare(flows: readonly Flow[], cfg: CaliberConfig, weights?: CaliberWeights, depths?: CaliberDepths): Map<string, FlowShare>;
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
export declare class StrideScheduler {
    private readonly unit;
    private readonly weights?;
    private pass;
    private vtime;
    constructor(unit?: number, weights?: CaliberWeights | undefined);
    private strideOf;
    next(tins: readonly {
        tin: Tin;
        count: number;
    }[]): Tin | null;
    get virtualTime(): number;
    passOf(tin: Tin): number;
}
//# sourceMappingURL=cake.d.ts.map