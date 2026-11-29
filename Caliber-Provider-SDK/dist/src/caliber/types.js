/**
 * Faithful constants from the reference YeAH controller
 * (DnsEngine/YeahController.cs, port of InviZible's Kotlin YeahController).
 */
export const YEAH = {
    MIN_WINDOW: 1,
    MAX_WINDOW: 16,
    EWMA_ALPHA: 0.125,
    FREE_THRESH: 1.05,
    COMPETE_THRESH: 1.25,
    FAILOVER_THRESH: 3.0,
    PHI: 8,
    Q_MAX_FRAC: 0.5,
    GAMMA: 1.0,
    EPSILON_SHIFT: 3,
    RHO: 16,
    STCP_AI: 8,
    FLOOR_LEAK: 1.02,
};
/**
 * Faithful tin weights/depths from the reference CAKE scheduler
 * (DnsEngine/CakeScheduler.cs): Critical=4/High=8/Normal=16 with
 * weights 100/50/12.
 */
export const TIN_WEIGHT = {
    interactive: 100,
    bulk: 50,
    probe: 12,
};
export const TIN_MAX_DEPTH = {
    interactive: 4,
    bulk: 8,
    probe: 16,
};
export const DEFAULT_CALIBER_CONFIG = {
    sustainableTokensPerMin: 60_000,
    burstAllowanceTokens: 20_000,
    targetLatencyMs: 2_000,
    codelIntervalSamples: 32,
    toolSizing: false,
    interactiveNeverPaced: true,
};
//# sourceMappingURL=types.js.map