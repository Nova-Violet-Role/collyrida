import type { Message, Usage, FinishReason } from "../llm/types.js";
import type { ToolCall } from "../tool/types.js";
import type { LoopConfig, LoopEvent, LoopState } from "./types.js";
export interface ThinkResult {
    readonly text: string;
    readonly toolCalls: ToolCall[];
    readonly usage: Usage;
    readonly finishReason: FinishReason;
}
export declare function thinkPhase(config: LoopConfig, emit: (event: LoopEvent) => void, systemPrompt: string, messages: readonly Message[], state: LoopState, sessionId: string, forceNoTools?: boolean, abort?: AbortSignal): Promise<ThinkResult>;
//# sourceMappingURL=think.d.ts.map