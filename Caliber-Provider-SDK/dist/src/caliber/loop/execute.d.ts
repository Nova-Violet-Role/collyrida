import type { Message } from "../llm/types.js";
import type { ToolCall } from "../tool/types.js";
import type { LoopConfig, LoopEvent, ToolCallLog } from "./types.js";
export interface ExecuteResult {
    readonly blocked: boolean;
}
export declare function executePhase(config: LoopConfig, emit: (event: LoopEvent) => void, assistantText: string, toolCalls: readonly ToolCall[], messages: Message[], toolCallLogs: ToolCallLog[], sessionId: string, abort?: AbortSignal): Promise<ExecuteResult>;
//# sourceMappingURL=execute.d.ts.map