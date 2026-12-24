import type { Message } from "../llm/types.js";
import type { Pruner, PruneConfig, TokenEstimator } from "./types.js";
export declare class DefaultPruner implements Pruner {
    private readonly estimator;
    constructor(estimator?: TokenEstimator);
    get tokenEstimator(): TokenEstimator;
    shouldPrune(messages: readonly Message[], maxTokens: number): boolean;
    prune(messages: readonly Message[], config: PruneConfig): Message[];
}
//# sourceMappingURL=pruner.d.ts.map