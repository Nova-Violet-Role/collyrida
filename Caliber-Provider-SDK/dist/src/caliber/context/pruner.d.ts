import type { Message } from "../llm/types.ts";
import type { Pruner, PruneConfig, TokenEstimator } from "./types.ts";
export declare class DefaultPruner implements Pruner {
    private readonly estimator;
    constructor(estimator?: TokenEstimator);
    get tokenEstimator(): TokenEstimator;
    shouldPrune(messages: readonly Message[], maxTokens: number): boolean;
    prune(messages: readonly Message[], config: PruneConfig): Message[];
}
//# sourceMappingURL=pruner.d.ts.map