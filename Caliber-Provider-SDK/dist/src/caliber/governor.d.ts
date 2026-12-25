import type { CaliberConfig, CaliberEnvelope, CaliberStats, LossSignal, Tin } from "./types.js";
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
 *
 * The bucket is charged what the provider bills, in two steps: the request
 * estimate before the send (the pace must happen before the bytes) and the
 * provider's own bill after the response. A turn therefore ends charged what
 * it was billed, not what the request looked like.
 */
export declare class Governor {
    private readonly cfg;
    private readonly now;
    private readonly entries;
    private readonly buckets;
    private readonly flows;
    /** The fence, nested with the user's own envelope. An envelope can only
     * tighten: `nest_le_fence` and `nest_of_user_exceeds` in
     * `proofs/EnvelopeNest.lean`. */
    private readonly effective;
    /** The user's patience nested inside the hard cap, so it can only shorten a
     * wait. `patience_never_increases`, same file. */
    private readonly patienceMs;
    /** The user's own class weights, when declared. `BucketShare` proves the
     * clamped weight is never negative and a zero total yields a zero share. */
    private readonly weights;
    /** The other half of patience: a capped send is not sent at all. */
    private readonly deferWhenCapped;
    constructor(cfg: CaliberConfig, now?: () => number, envelope?: CaliberEnvelope);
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
     * accident. Proved: BucketShare.shares_sum_le_pool.
     */
    private shareOf;
    private bucket;
    /**
     * Charge a flow's bucket and report the resulting deficit.
     *
     * The bucket refills at the flow's share of the window's rate, capped at the
     * burst allowance, and the charge may take it below zero — that negative
     * balance IS the backpressure. The debt is floored at what the pace cap can
     * repay, so a burst cannot hold the flow at the cap forever.
     * Proved: BucketShare.charge_ge_floor, BucketShare.deficit_le_cap.
     */
    private drain;
    /**
     * Delay this send. `costTokens` is the request's estimated size: it drains
     * the flow's bucket whether or not the tin is paced, because the provider
     * bills the request either way. The delay is the larger of the CoDel early
     * signal and the bucket deficit, capped so a deep deficit never sleeps for
     * long.
     */
    paceDelayMs(scope: string, tin: Tin, costTokens?: number, flow?: string): number;
    /**
     * Delay this send, and say whether it should go out at all.
     *
     * The uncapped delay is what the bucket and CoDel ask for; patience caps it.
     * Deferral is the other half of patience: when the uncapped delay exceeds
     * patience AND the user asked for deferral, the send does not happen.
     *
     * The law is narrow on purpose — deferral only ever removes a send that was
     * ALREADY being capped, so it cannot touch a send that fits inside patience.
     * Proved in `proofs/Settlement.lean`: `defer_preserves_fitting`,
     * `deferred_implies_capped`, `sent_delay_le_patience`, `defer_never_lengthens`.
     */
    pace(scope: string, tin: Tin, costTokens?: number, flow?: string): {
        delayMs: number;
        cappedMs: number;
        deferred: boolean;
    };
    /**
     * Settle a turn against the provider's bill.
     *
     * The request estimate went in before the send; the bill comes back after
     * the response. The flow is charged the REST of the bill, so the turn ends
     * charged what the provider billed when the bill covers the estimate, and
     * the estimate itself (never refunded) when it does not — charged, in
     * short, max(estimate, billed). A settlement that arrives twice
     * finds nothing pending and charges nothing.
     * Proved: Settlement.turn_charge, Settlement.settle_none_eq.
     */
    settle(scope: string, flow: string, billedTokens: number): void;
    /**
     * Forgive one pace charge when its send fails.
     *
     * A failed attempt keeps nothing: at most `costTokens` comes off the
     * pending charge and the lifetime counter together, so `chargedTokens`
     * never goes negative (`charged >= pending` holds at every pace, and
     * both move by the same forgiven amount). Forgiving finds nothing
     * pending after a settle and charges nothing — a second settle still
     * finds nothing, exactly as before.
     *
     * Forgive releases the CHARGE, not the bucket deficit: failed sends
     * used the link, so future pacing stays conservative while the token
     * accounting is restored. Proved in
     * `proofs/Settlement.lean`: `forgive_full`, `forgive_none_eq`,
     * `forgive_le`, `forgive_exact`, `turn_charge`.
     */
    forgive(scope: string, flow: string, costTokens: number): void;
    observe(scope: string, rttMs: number): void;
    onLoss(scope: string, kind: LossSignal): void;
    windowOf(scope: string): number;
    stats(scope: string): CaliberStats | undefined;
    scopes(): string[];
}
//# sourceMappingURL=governor.d.ts.map