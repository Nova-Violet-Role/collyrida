import type { LossSignal } from "./types.ts";
/** The window law regime: slow-start, yeah, competing, or recovery after loss. */
export type YeahMode = "slow-start" | "yeah" | "competing" | "recovery";
/** The window law full state for one scope. */
export interface YeahState {
    readonly cwnd: number;
    readonly mode: YeahMode;
    readonly slowStart: boolean;
    readonly baseRttMs: number;
    readonly rttBaseFloorMs: number;
    readonly qPackets: number;
    readonly renoCount: number;
    readonly fastMode: boolean;
    readonly cwndCnt: number;
}
/**
 * Faithful port of the canonical YeAH brain (DnsEngine/YeahController.cs,
 * ApplyCanonical + ApplyTimeoutPenaltyLocked + ApplyFailoverPenalty).
 *
 * The window cwnd is a small integer 1..16, a flow multiplier, never an
 * output cap. The model's max output tokens and effort are untouched by this
 * law; the window only scales how much of the fair-share rate a session may
 * flow.
 *
 * Key mechanics:
 * - Leaky-bucket true-min RTT floor (drifts up ×1.02 to re-learn).
 * - Q = (rtt − floor)·(cwnd/rtt) backlog estimate; qThreshold = cwnd·0.5.
 * - Slow start doubles on free/fast samples, halves on first competition.
 * - Fast path (q < threshold && l < 1/PHI): STCP additive +1 every
 *   min(cwnd, 8) samples.
 * - Precautionary decongestion sheds min(q/GAMMA, cwnd>>3) BEFORE any loss.
 * - Loss: renoCount > RHO(16) → full halve; else gentle clamp of cwnd to
 *   the current backlog between cwnd/2 and cwnd.
 * - Failover: hard reset to MIN and re-learn.
 */
export declare class YeahLaw {
    private readonly maxWindow;
    private s;
    constructor(maxWindow?: number);
    get state(): YeahState;
    get cwnd(): number;
    get mode(): YeahMode;
    get qPackets(): number;
    get renoCount(): number;
    get rttBaseFloorMs(): number;
    onSample(rttMs: number): void;
    /** Timeout/rate-limit penalty (ApplyTimeoutPenaltyLocked, canonical). */
    onLoss(_kind: LossSignal): void;
    /** Hard failover (ApplyFailoverPenalty, canonical): collapse and re-learn. */
    onFailover(): void;
    /**
     * Map the window to a token rate: cwnd = MAX_WINDOW gives the full
     * fair-share sustainable rate; cwnd = 1 gives 1/16 of it. This is the
     * only place the window touches a rate, it never touches output caps.
     */
    rateFor(fairShareSustainable: number): number;
}
//# sourceMappingURL=yeah.d.ts.map