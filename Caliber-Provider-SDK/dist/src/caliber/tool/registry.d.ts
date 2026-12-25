import type { Tool } from "./types.ts";
import type { ToolRegistry } from "./executor-types.ts";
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