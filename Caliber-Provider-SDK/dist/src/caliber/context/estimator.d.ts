import type { Message } from "../llm/types.ts";
import type { EstimateExtras, TokenEstimator } from "./types.ts";
export declare const DEFAULT_CHARS_PER_TOKEN = 4;
/** Simple heuristic: total characters / charsPerToken */
export declare class CharBasedEstimator implements TokenEstimator {
    private readonly charsPerToken;
    constructor(charsPerToken?: number);
    estimate(messages: readonly Message[], extra?: EstimateExtras): number;
}
export declare const DEFAULT_ALPHA = 0.3;
/** Learns from real LLM usage data via Exponential Moving Average */
export declare class AdaptiveEstimator implements TokenEstimator {
    private charsPerToken;
    private readonly alpha;
    constructor(config?: {
        readonly initialCharsPerToken?: number;
        readonly alpha?: number;
    });
    estimate(messages: readonly Message[], extra?: EstimateExtras): number;
    calibrate(actualInputTokens: number, messages: readonly Message[], extra?: EstimateExtras): void;
    /** Current chars-per-token ratio (for debugging/testing) */
    get currentRatio(): number;
}
//# sourceMappingURL=estimator.d.ts.map