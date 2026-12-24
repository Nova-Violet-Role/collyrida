import type { MCPClient, MCPToolDefinition, MCPToolCallResult } from "./types.js";
export interface HttpMCPClientConfig {
    readonly id: string;
    readonly name: string;
    readonly url: string;
    readonly authorizationToken?: string;
    readonly headers?: Readonly<Record<string, string>>;
    readonly timeout?: number;
}
export declare class HttpMCPClient implements MCPClient {
    readonly id: string;
    readonly name: string;
    private readonly config;
    private nextId;
    private sessionId;
    private connected;
    constructor(config: HttpMCPClientConfig);
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    listTools(): Promise<readonly MCPToolDefinition[]>;
    callTool(name: string, args: Record<string, unknown>): Promise<MCPToolCallResult>;
    private buildHeaders;
    /**
     * One call with exactly one recovery: on a 404 with a session id, the
     * server forgot the session, so reconnect once and replay once; anything
     * else — including a second 404 — throws. Proved in
     * `CaliberMCP` (`classify_*`: only 404-with-session recovers, never 401;
     * `attempts_le_two`; `recover_*`). The handshake itself never recovers:
     * failing `initialize` means the endpoint is wrong, and by the model a
     * call without a session is simply denied.
     */
    private request;
    private requestOnce;
    private notify;
}
//# sourceMappingURL=http-mcp-client.d.ts.map