import type { MCPClient, MCPToolDefinition, MCPToolCallResult } from "./types.ts";
export interface StdioMCPClientConfig {
    readonly id: string;
    readonly name: string;
    readonly command: string;
    readonly args?: readonly string[];
    readonly env?: Readonly<Record<string, string>>;
    readonly cwd?: string;
    readonly timeout?: number;
}
export declare class StdioMCPClient implements MCPClient {
    readonly id: string;
    readonly name: string;
    private readonly config;
    private readonly rpc;
    private process;
    private connected;
    constructor(config: StdioMCPClientConfig);
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    listTools(): Promise<readonly MCPToolDefinition[]>;
    callTool(name: string, args: Record<string, unknown>): Promise<MCPToolCallResult>;
    private ensureConnected;
    private sendMessage;
    private request;
    private notify;
}
//# sourceMappingURL=stdio-mcp-client.d.ts.map