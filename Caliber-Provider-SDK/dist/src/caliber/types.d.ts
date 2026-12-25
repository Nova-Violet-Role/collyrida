/** A traffic class: interactive (the human turn), bulk (background work), probe (cheap checks). */
export type Tin = "interactive" | "bulk" | "probe";
/** Why a send counts as loss: rate-limit (429), overload (503/504/529), or context-overflow. */
export type LossSignal = "rate-limit" | "overload" | "context-overflow";
/**
 * Faithful constants from the reference YeAH controller
 * (DnsEngine/YeahController.cs, port of InviZible's Kotlin YeahController).
 */
export declare const YEAH: {
    readonly MIN_WINDOW: 1;
    readonly MAX_WINDOW: 16;
    readonly EWMA_ALPHA: 0.125;
    readonly FREE_THRESH: 1.05;
    readonly COMPETE_THRESH: 1.25;
    readonly FAILOVER_THRESH: 3;
    readonly PHI: 8;
    readonly Q_MAX_FRAC: 0.5;
    readonly GAMMA: 1;
    readonly EPSILON_SHIFT: 3;
    readonly RHO: 16;
    readonly STCP_AI: 8;
    readonly FLOOR_LEAK: 1.02;
};
/**
 * Faithful tin weights/depths from the reference CAKE scheduler
 * (DnsEngine/CakeScheduler.cs): Critical=4/High=8/Normal=16 with
 * weights 100/50/12.
 */
export declare const TIN_WEIGHT: Record<Tin, number>;
/**
 * The user's own class weights, replacing the default 100 / 50 / 12.
 *
 * A missing field keeps the default. A declared weight is clamped at zero: a
 * negative declaration is a zero declaration, never a negative budget.
 *
 * Proved in `proofs/BucketShare.lean`: `weightClamp_nonpos`,
 * `weightClamp_int`, `shareOf_zero_total`, `shares_sum_le_pool`.
 */
export type CaliberWeights = Partial<Record<Tin, number>>;
/**
 * The user's own class depths: how many flows a class may serve at once.
 *
 * A flow beyond its class's depth is shed, no share, no burst, which the rate
 * floor turns into a hard defer rather than a stall. The oldest flows keep their
 * share, so a fresh burst cannot evict the session it was meant to leave alone.
 *
 * Proved in `proofs/BucketShare.lean`: `served_le_depth` (depth zero
 * serves none), `weightClamp_nonpos`, `shares_sum_le_pool`.
 */
export type CaliberDepths = Partial<Record<Tin, number>>;
/** How many flows each class serves at once by default; beyond depth, the newest flows shed. */
export declare const TIN_MAX_DEPTH: Record<Tin, number>;
/** Per-scope counters: window, mode, last RTT, pace and loss counts, flow rate, tokens charged. */
export interface CaliberStats {
    readonly cwnd: number;
    readonly mode: string;
    readonly lastRttMs: number;
    readonly pacedCount: number;
    readonly lossCount: number;
    readonly flowRatePerMin: number;
    /** Tokens this scope has been charged for the turns it owns: the request
     * estimate at pace time, then the rest of the provider's own bill at
     * settlement, so a settled turn is charged the bill exactly once. One turn
     * belongs to one scope; a second scope holding a copy would spend the
     * cluster's shared budget twice. */
    readonly chargedTokens: number;
}
/** The provider fence: the seven tuned bounds every scope is governed by (see TUNING_DERIVATION). */
export interface CaliberConfig {
    readonly sustainableTokensPerMin: number;
    readonly burstAllowanceTokens: number;
    readonly targetLatencyMs: number;
    readonly codelSigmaMultiple: number;
    readonly maxWindow: number;
    readonly toolSizing: boolean;
    readonly interactiveNeverPaced: boolean;
}
/** The default fence, from the measured 604-token turn: 60 000/min sustained, 20 000 burst. */
export declare const DEFAULT_CALIBER_CONFIG: CaliberConfig;
/**
 * The tuning block: every configurable value with the derivation that earns it.
 *
 * A value with no derivation is a guess wearing a config file, so
 * `test/caliber-tuning.test.ts` refuses a block where any field lacks one, where
 * a derivation cites no source, or where an `unmeasured` value is not sitting at
 * its conservative default.
 *
 * `measured` names a file that produced the number; `proved` names a theorem in
 * `proofs/`; `unmeasured` means no measurement exists and the value stays at
 * the default that assumes the least.
 */
export interface TuningDerivation {
    readonly source: "measured" | "proved" | "unmeasured";
    readonly note: string;
}
/** Every configurable value with the derivation that earns it: measured, proved, or honestly unmeasured. */
export declare const TUNING_DERIVATION: Record<keyof CaliberConfig, TuningDerivation>;
/**
 * The user's own envelope: a second, tighter set of the same kinds of bound the
 * provider sets. The engine takes the smaller of the two, so an envelope can
 * only tighten, never loosen, the fence it is nested inside.
 *
 * Absent fields inherit the fence unchanged. This is the one operation that was
 * missing from the user's surface: without it the user lives entirely inside the
 * provider's arithmetic.
 *
 * Proved in `proofs/EnvelopeNest.lean`.
 */
export interface CaliberEnvelope {
    /** The user's own ceiling on spend per minute, nested inside the fence's. */
    readonly budgetTokensPerMin?: number;
    /** The user's own ceiling on a single burst, nested inside the fence's. */
    readonly burstAllowanceTokens?: number;
    /** The longest the user will wait for a departure slot, nested inside the
     * engine's hard pace cap. Patience can only shorten a wait. */
    readonly patienceMs?: number;
    /** The other half of patience: when a send would have been capped, do not
     * send it at all. Deferral only ever removes a send that was ALREADY being
     * capped, so turning it on cannot change a send that fits inside patience.
     * Proved in `proofs/Settlement.lean`. */
    readonly deferWhenCapped?: boolean;
    /** The user's own class weights, replacing the default 100 / 50 / 12. */
    readonly weights?: CaliberWeights;
}
//# sourceMappingURL=types.d.ts.map