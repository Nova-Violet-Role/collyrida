import type { Tool } from "../tool/types.ts";
import type { ToolRegistry } from "../tool/executor-types.ts";
import type { MCPClient } from "./types.ts";
export interface MCPBridgeOptions {
    readonly toolPrefix?: string;
    readonly includeFilter?: readonly string[];
    readonly excludeFilter?: readonly string[];
}
export declare class MCPToolBridge {
    private readonly client;
    private readonly prefix;
    private readonly include?;
    private readonly exclude?;
    constructor(client: MCPClient, options?: MCPBridgeOptions);
    discoverTools(): Promise<readonly Tool[]>;
    registerAll(registry: ToolRegistry): Promise<void>;
    static registerFromClients(clients: readonly MCPClient[], registry: ToolRegistry, options?: MCPBridgeOptions): Promise<void>;
    private convertTool;
    private shouldInclude;
}
//# sourceMappingURL=bridge.d.ts.map