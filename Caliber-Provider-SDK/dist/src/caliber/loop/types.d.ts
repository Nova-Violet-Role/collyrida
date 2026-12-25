import type { LLMAdapter, Message, UserContent } from "../llm/types.ts";
import type { ToolRegistry, ToolExecutor } from "../tool/executor-types.ts";
import type { ToolContentBlock } from "../tool/types.ts";
import type { HookManager } from "../hook/types.ts";
import type { ContextBuilder, Pruner, Compactor, TokenEstimator } from "../context/types.ts";
import type { SkillRegistry, SkillDetector, SkillLoader } from "../skill/types.ts";
import type { AgentConfig, SubagentRunner } from "../agent/types.ts";
import type { MemoryStore } from "../memory/types.ts";
import type { MCPClient } from "../mcp/types.ts";
import type { StorageBackend } from "../storage/types.ts";
export declare enum LoopPhase {
    Idle = "idle",
    Gathering = "gathering",
    Planning = "planning",
    Thinking = "thinking",
    Executing = "executing",
    Verifying = "verifying",
    Done = "done",
    Error = "error"
}
export interface LoopState {
    readonly phase: LoopPhase;
    readonly iteration: number;
    readonly maxIterations: number;
    readonly tokenUsage: Readonly<{
        input: number;
        output: number;
    }>;
    readonly toolCallCount: number;
    readonly blocked: boolean;
    readonly error?: string;
}
export type StateAction = {
    readonly type: "next_phase";
    readonly phase: LoopPhase;
} | {
    readonly type: "increment_iteration";
} | {
    readonly type: "add_tokens";
    readonly usage: Readonly<{
        input: number;
        output: number;
    }>;
} | {
    readonly type: "add_tool_calls";
    readonly count: number;
} | {
    readonly type: "set_blocked";
    readonly reason: string;
} | {
    readonly type: "set_error";
    readonly error: string;
} | {
    readonly type: "reset_blocked";
};
export interface RunOptions {
    readonly abort?: AbortSignal;
    readonly history?: readonly Message[];
}
export interface RunnableLoop {
    run(input: UserContent, sessionId: string, options?: RunOptions): Promise<LoopResult>;
}
export interface LoopConfig {
    readonly llm: LLMAdapter;
    readonly agent: AgentConfig;
    readonly tools: ToolRegistry;
    readonly executor: ToolExecutor;
    readonly hooks: HookManager;
    readonly context: ContextBuilder;
    readonly pruner?: Pruner;
    readonly compactor?: Compactor;
    readonly skills?: SkillRegistry;
    readonly skillDetector?: SkillDetector;
    readonly skillLoader?: SkillLoader;
    readonly subagentRunner?: SubagentRunner;
    readonly memory?: MemoryStore;
    readonly storage?: StorageBackend;
    readonly mcpClients?: readonly MCPClient[];
    readonly tokenEstimator?: TokenEstimator;
    readonly maxContextTokens?: number;
    readonly prunePreserveLastN?: number;
    readonly memoryMaxResults?: number;
    readonly planMode?: boolean;
    readonly approvedPlan?: string;
    readonly toolExtensions?: Readonly<Record<string, unknown>>;
    readonly onEvent?: (event: LoopEvent) => void;
}
export type LoopEvent = {
    readonly type: "phase:change";
    readonly from: LoopPhase;
    readonly to: LoopPhase;
} | {
    readonly type: "text:delta";
    readonly text: string;
} | {
    readonly type: "reasoning:delta";
    readonly text: string;
} | {
    readonly type: "tool:start";
    readonly callId: string;
    readonly name: string;
    readonly args: Record<string, unknown>;
} | {
    readonly type: "tool:end";
    readonly callId: string;
    readonly result: Readonly<{
        success: boolean;
        content: string | readonly ToolContentBlock[];
    }>;
} | {
    readonly type: "tool:progress";
    readonly callId: string;
    readonly progress: number;
    readonly total?: number;
    readonly message?: string;
} | {
    readonly type: "iteration:end";
    readonly iteration: number;
    readonly usage: Readonly<{
        input: number;
        output: number;
    }>;
} | {
    readonly type: "plan:ready";
    readonly plan: string;
} | {
    readonly type: "done";
    readonly result: LoopResult;
} | {
    readonly type: "error";
    readonly error: string;
};
export interface ToolCallLog {
    readonly name: string;
    readonly args: Record<string, unknown>;
    readonly result?: string;
    readonly error?: string;
}
export interface LoopResult {
    readonly success: boolean;
    readonly output: string;
    readonly iterations: number;
    readonly totalTokens: Readonly<{
        input: number;
        output: number;
    }>;
    readonly toolCalls: readonly ToolCallLog[];
    readonly messages: readonly Message[];
    readonly finishReason: "complete" | "max_iterations" | "blocked" | "error" | "cancelled" | "plan_pending";
}
//# sourceMappingURL=types.d.ts.map