import type { ToolCall, ToolContext } from "./types.js";
import type { ToolRegistry, ToolExecutor, ToolExecutionResult, OnToolProgress } from "./executor-types.js";
import type { ToolMiddlewarePipeline } from "./middleware-types.js";
export declare class DefaultToolExecutor implements ToolExecutor {
    private readonly registry;
    private readonly pipeline?;
    constructor(registry: ToolRegistry, pipeline?: ToolMiddlewarePipeline | undefined);
    execute(calls: readonly ToolCall[], context: ToolContext, onProgress?: OnToolProgress): Promise<ToolExecutionResult>;
}
//# sourceMappingURL=executor.d.ts.map