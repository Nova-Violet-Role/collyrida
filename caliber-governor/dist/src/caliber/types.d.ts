export type Tin = "interactive" | "bulk" | "probe";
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
export declare const TIN_MAX_DEPTH: Record<Tin, number>;
export interface CaliberStats {
    readonly cwnd: number;
    readonly mode: string;
    readonly lastRttMs: number;
    readonly pacedCount: number;
    readonly lossCount: number;
    readonly flowRatePerMin: number;
    /** Tokens this scope has been charged: the request estimate, plus the
     * provider's own bill once the turn settles. */
    readonly chargedTokens: number;
}
export interface CaliberConfig {
    readonly sustainableTokensPerMin: number;
    readonly burstAllowanceTokens: number;
    readonly targetLatencyMs: number;
    readonly codelIntervalSamples: number;
    readonly toolSizing: boolean;
    readonly interactiveNeverPaced: boolean;
}
export declare const DEFAULT_CALIBER_CONFIG: CaliberConfig;
//# sourceMappingURL=types.d.ts.map