import type { Message, LLMAdapter } from "../llm/types.ts";
import type { Compactor } from "./types.ts";
export interface CompactorConfig {
    readonly model?: string;
    readonly preserveLastN?: number;
    readonly maxSummaryTokens?: number;
    readonly temperature?: number;
}
export declare class LLMCompactor implements Compactor {
    private readonly llm;
    private readonly config?;
    constructor(llm: LLMAdapter, config?: CompactorConfig | undefined);
    compact(messages: readonly Message[], focusHint?: string): Promise<Message[]>;
    private summarize;
}
//# sourceMappingURL=compactor.d.ts.map