import type { Tool } from "./types.js";
import type { ToolRegistry } from "./executor-types.js";
export declare class DefaultToolRegistry implements ToolRegistry {
    private readonly tools;
    register(tool: Tool): void;
    get(name: string): Tool | undefined;
    getAll(): readonly Tool[];
    getDeferred(): readonly Tool[];
    getNonDeferred(): readonly Tool[];
    has(name: string): boolean;
}
//# sourceMappingURL=registry.d.ts.map