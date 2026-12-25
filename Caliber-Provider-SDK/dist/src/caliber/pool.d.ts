/** One endpoint record: failures so far and whether it is demoted out of service. */
export interface EndpointHealth {
    readonly id: string;
    readonly failures: number;
    readonly demoted: boolean;
    readonly demotedAtMs: number;
}
/** The pool as an operator sees it: every endpoint, the healthy, the demoted. */
export interface PoolState {
    readonly endpoints: readonly EndpointHealth[];
    readonly healthy: readonly string[];
    readonly demoted: readonly string[];
}
/** Pool policy: failures before demotion and the cooldown before a retry. */
export interface PoolOptions {
    /** Consecutive failures before an endpoint is taken out of service. */
    readonly failuresToDemote?: number;
    /** How long a demoted endpoint stays out before it is tried again. */
    readonly cooldownMs?: number;
    /** Clock, injectable for tests. */
    readonly now?: () => number;
}
/**
 * Failover routing across a fleet of endpoints.
 *
 * The congestion law already knows how to collapse its window when an endpoint
 * fails. What it cannot do is decide WHERE the next request goes. That is
 * routing, and its safety property is not about congestion at all, it is about
 * never running out of places to send.
 *
 * Two rules, both proved in proofs/CaliberPool.lean:
 *
 *   1. `pick_mem`, the chosen endpoint is one of the pool's. Routing never
 *      invents an endpoint that does not exist.
 *   2. `pick_exists`, a non-empty pool ALWAYS yields an endpoint, and
 *      `last_healthy_survives` says the final healthy endpoint is never demoted
 *      away. A pool that demotes eagerly is worse than no pool: it converts one
 *      endpoint's bad day into a total outage.
 *
 * The second rule is the one that matters in production, so the implementation
 * states it twice: demotion is refused when it would empty the healthy set, and
 * `pick` falls back to the whole pool rather than returning nothing.
 */
export declare class EndpointPool {
    private readonly health;
    private readonly order;
    private readonly failuresToDemote;
    private readonly cooldownMs;
    private readonly now;
    constructor(endpoints: readonly string[], options?: PoolOptions);
    /** Whether an endpoint is currently out of service (respecting the cooldown). */
    private isOut;
    private healthyIds;
    /**
     * Pick the endpoint to send to, honouring the caller's preference when it can.
     *
     * `preferred` is the user's choice of which endpoint carries this flow. It is a
     * TIE-BREAK inside the healthy set, never an override of demotion: the user
     * chooses which of their working endpoints carries a flow, and the pool keeps
     * deciding what is working. A preference for a demoted endpoint, or for one the
     * pool does not hold, is ignored rather than refused, the pool's law is
     * "always yield a place to send", and a typo must not break it.
     *
     * Falls back to the whole pool when every endpoint is demoted, because
     * refusing to route is worse than routing to a degraded endpoint.
     * Proved: `CaliberRoute.route_mem`, `route_honours_healthy`,
     * `route_ignores_demoted`, `route_exists`.
     */
    pick(preferred?: string): string | undefined;
    /** A success clears the endpoint's failure count and returns it to service. */
    reportSuccess(id: string): void;
    /**
     * A loss counts against the endpoint and may demote it, but never the last
     * healthy one. Demoting the final endpoint would leave nowhere to send, so the
     * pool keeps it and lets `state()` report the problem instead.
     */
    reportLoss(id: string): void;
    /** Every endpoint with its health, for an operator who needs to see the fleet. */
    state(): PoolState;
}
//# sourceMappingURL=pool.d.ts.map