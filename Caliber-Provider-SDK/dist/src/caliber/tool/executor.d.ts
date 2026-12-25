import type { ToolCall, ToolContext } from "./types.ts";
import type { ToolRegistry, ToolExecutor, ToolExecutionResult, OnToolProgress } from "./executor-types.ts";
import type { ToolMiddlewarePipeline } from "./middleware-types.ts";
export declare class DefaultToolExecutor implements ToolExecutor {
    private readonly registry;
    private readonly pipeline?;
    constructor(registry: ToolRegistry, pipeline?: ToolMiddlewarePipeline | undefined);
    execute(calls: readonly ToolCall[], context: ToolContext, onProgress?: OnToolProgress): Promise<ToolExecutionResult>;
}
//# sourceMappingURL=executor.d.ts.map