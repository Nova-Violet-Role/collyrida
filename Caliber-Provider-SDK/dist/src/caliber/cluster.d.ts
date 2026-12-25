import type { CaliberConfig, CaliberStats, LossSignal, Tin } from "./types.ts";
/** The root bucket as an operator sees it: tokens, burst, rate, governed scopes. */
export interface ClusterState {
    readonly tokens: number;
    readonly burst: number;
    readonly ratePerMin: number;
    readonly scopes: string[];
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
export declare class Cluster {
    private readonly cfg;
    private readonly now;
    private readonly governor;
    private readonly root;
    constructor(cfg: CaliberConfig, now?: () => number);
    /** The root's rate, floored at one token per minute so the deficit is never a no-op. */
    private ratePerMs;
    /**
     * Charge the root and report how long it wants to wait.
     *
     * The debt is floored at what the pace cap can repay, exactly as the per-flow
     * bucket is, so a burst cannot hold the fleet at the cap forever.
     */
    private chargeRoot;
    /**
     * The delay this send must observe: the scope's own verdict and the root's,
     * whichever is larger, capped. Both are enforced; neither is dropped.
     */
    delayMs(scope: string, tin: Tin, costTokens?: number, flow?: string): number;
    observe(scope: string, rttMs: number): void;
    onLoss(scope: string, kind: LossSignal): void;
    windowOf(scope: string): number;
    /**
     * The per-scope stats this cluster holds.
     *
     * The report must read from the governor that actually measured the traffic,
     * and that is this one, not the Effect service, which is a separate instance
     * and would report zeros for scopes it never saw. Exposing it here is what
     * makes the aggregate view honest.
     */
    statsOf(scope: string): CaliberStats | undefined;
    /** The root state, for an operator who needs to see the ceiling without logs. */
    state(): ClusterState;
    /**
     * The coordination-free split for many processes: each scope gets its weight's
     * share of the global budget and never more. The slices cannot sum past the
     * whole, so N processes do not buy N times the budget.
     */
    static split(globalPerMin: number, weights: readonly number[]): number[];
}
//# sourceMappingURL=cluster.d.ts.map