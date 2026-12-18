import type { LossSignal, Tin } from "../types";
/**
 * The governed LLM seam for the awesome-agent-sdk merge.
 *
 * The awesome loop thinks above an `LLMAdapter`; this decorator paces each
 * send through the governor, observes the headers-time, reports loss by
 * status and settles with the provider bill — without rewriting one
 * content byte. Structural throughout: no `@awesome-agent/*` import, so
 * the seam stays usable without the SDK (the caliber-adapter.ts precedent).
 * The real `LLMAdapter` satisfies these shapes at the composition entry.
 *
 * Ordering (RRD-5): retry lives OUTSIDE. Every attempt passes through
 * this seam, so each attempt paces and reports; this unit never retries.
 * Backoff ownership (RRD-6): the governor pace prices congestion spacing,
 * the outer retry prices failure backoff; both apply.
 *
 * Accounting (proved in scratch/governed-turn-charge.lean): failed
 * attempts keep their estimate — `settle` charges `max(0, bill - pending)`
 * once — so a retried turn charges `max(sum(estimates), bill)`, not the
 * bill. Forgiving would invent a refund the provider never gave.
 */
export interface GovernedUsage {
    readonly inputTokens: number;
    readonly outputTokens: number;
}
export interface GovernedStream {
    [Symbol.asyncIterator](): AsyncIterator<unknown>;
    readonly usage: Promise<GovernedUsage>;
    readonly finishReason: Promise<unknown>;
}
export interface GovernedInner {
    stream(request: unknown): Promise<GovernedStream>;
}
/** The governor surface this seam touches. Effect-free and structural. */
export interface GovernedCaliber {
    paceDelayMs(scope: string, tin: Tin, costTokens?: number, flow?: string): Promise<number>;
    observe(scope: string, rttMs: number): Promise<void>;
    onLoss(scope: string, kind: LossSignal): Promise<void>;
    settle(scope: string, flow: string, billedTokens: number): Promise<void>;
    forgive(scope: string, flow: string, costTokens: number): Promise<void>;
}
export interface GovernedLLMOptions {
    readonly caliber: GovernedCaliber;
    readonly scope: string;
    readonly flow: string;
    readonly tin?: Tin;
    /** Request size estimate when the caller knows better than the seam. */
    readonly estimateCost?: number;
}
export declare class GovernedLLMAdapter {
    private readonly inner;
    private readonly options;
    constructor(inner: GovernedInner, options: GovernedLLMOptions);
    stream(request: unknown): Promise<GovernedStream>;
}
//# sourceMappingURL=governed-llm-adapter.d.ts.map