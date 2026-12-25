import type { Message } from "../llm/types.ts";
import type { ToolCall } from "../tool/types.ts";
import type { LoopConfig, LoopEvent, ToolCallLog } from "./types.ts";
export interface ExecuteResult {
    readonly blocked: boolean;
}
export declare function executePhase(config: LoopConfig, emit: (event: LoopEvent) => void, assistantText: string, toolCalls: readonly ToolCall[], messages: Message[], toolCallLogs: ToolCallLog[], sessionId: string, abort?: AbortSignal): Promise<ExecuteResult>;
//# sourceMappingURL=execute.d.ts.map