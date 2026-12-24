import type { ToolResult } from "./types.js";
import type { Middleware, MiddlewareContext, MiddlewareResult, ToolMiddlewarePipeline } from "./middleware-types.js";
export declare class MiddlewarePipeline implements ToolMiddlewarePipeline {
    private readonly middlewares;
    add(middleware: Middleware): void;
    remove(name: string): void;
    runBefore(ctx: MiddlewareContext): Promise<MiddlewareResult>;
    runAfter(ctx: MiddlewareContext, result: ToolResult): Promise<ToolResult>;
}
//# sourceMappingURL=pipeline.d.ts.map