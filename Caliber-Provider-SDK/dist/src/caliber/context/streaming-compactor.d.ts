import type { Message, LLMAdapter } from "../llm/types.js";
import type { Compactor } from "./types.js";
export interface StreamingCompactorConfig {
    readonly model?: string;
    readonly preserveLastN?: number;
    readonly maxSummaryTokens?: number;
    readonly compactThreshold?: number;
    readonly temperature?: number;
}
export declare class StreamingCompactor implements Compactor {
    private readonly llm;
    private readonly config?;
    private existingSummary;
    private summarizedCount;
    constructor(llm: LLMAdapter, config?: StreamingCompactorConfig | undefined);
    compact(messages: readonly Message[], focusHint?: string): Promise<Message[]>;
    reset(): void;
    private summarizeIncremental;
}
//# sourceMappingURL=streaming-compactor.d.ts.map