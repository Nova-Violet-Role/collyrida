import type { CaliberConfig, CaliberStats, LossSignal, Tin } from "./types";
/**
 * Per-scope governor: one YeAH law + one CoDel early-signal tracker per
 * scope (a scope is a provider endpoint). The law's window scales the flow
 * through a token bucket per flow (a flow is a session); the bucket drains at
 * the flow's fair share of the window's rate and refills with its share of
 * the burst allowance. CoDel paces before the provider queue overflows.
 * Pure, synchronous, unit-testable — the Effect service wraps it.
 *
 * Fair share is the CAKE half: concurrent flows split the rate by tin weight
 * (interactive 100, bulk 50, probe 12), so a compaction burst cannot starve
 * the human turn. A flow that goes quiet for FLOW_TTL_MS gives its share
 * back. Nothing here writes a token cap; it only delays.
 */
export declare class Governor {
    private readonly cfg;
    private readonly now;
    private readonly entries;
    private readonly buckets;
    private readonly flows;
    constructor(cfg: CaliberConfig, now?: () => number);
    private entry;
    private touchFlow;
    /** Live flows for a scope; flows quiet past the TTL are forgotten. */
    private activeFlows;
    /**
     * This flow's share of the sustainable rate and the burst allowance. The flow
     * is included explicitly rather than relied on from the active set: a share
     * map that happened to miss it used to fall back to the WHOLE pool, which is
     * the most permissive answer a safety path can give. Including it makes the
     * weight total always contain the flow, so its share is never the pool by
     * accident. Proved: CaliberGovernor.share_sum_le_pool.
     */
    private shareOf;
    private bucket;
    /**
     * Delay this send. `costTokens` is the request's estimated size: it drains
     * the flow's bucket whether or not the tin is paced, because the provider
     * bills the request either way. The delay is the larger of the CoDel early
     * signal and the bucket deficit, capped so a deep deficit never sleeps for
     * long.
     */
    paceDelayMs(scope: string, tin: Tin, costTokens?: number, flow?: string): number;
    observe(scope: string, rttMs: number): void;
    onLoss(scope: string, kind: LossSignal): void;
    windowOf(scope: string): number;
    stats(scope: string): CaliberStats | undefined;
    scopes(): string[];
}
//# sourceMappingURL=governor.d.ts.map