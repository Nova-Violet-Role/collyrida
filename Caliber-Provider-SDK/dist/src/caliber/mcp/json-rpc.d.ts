import type { MCPMessage } from "./types.ts";
export declare const JSONRPC_VERSION: "2.0";
export interface PendingRequest {
    readonly resolve: (result: unknown) => void;
    readonly reject: (error: Error) => void;
}
export declare class JsonRpcClient {
    private nextId;
    private readonly pending;
    createRequest(method: string, params?: Record<string, unknown>): MCPMessage;
    waitForResponse(id: number): Promise<unknown>;
    handleMessage(message: MCPMessage): void;
    request(method: string, params: Record<string, unknown> | undefined, send: (msg: MCPMessage) => Promise<void>): Promise<unknown>;
    clear(): void;
}
//# sourceMappingURL=json-rpc.d.ts.map