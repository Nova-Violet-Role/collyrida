/** Base class for all agent errors. */
export declare class AgentError extends Error {
    constructor(message: string);
}
/** LLM HTTP request failed (429, 500, etc.). */
export declare class LLMRequestError extends AgentError {
    readonly statusCode: number;
    readonly responseBody: string;
    readonly retryAfterMs?: number;
    constructor(statusCode: number, responseBody: string, retryAfterMs?: number);
}
/** Parse a Retry-After header value (delay-seconds or HTTP-date) to ms. */
export declare function parseRetryAfterMs(value: string | null | undefined, now?: number): number | undefined;
/** LLM response body is null — streaming not supported. */
export declare class LLMStreamError extends AgentError {
    constructor(message?: string);
}
/** LLM call blocked by hook. */
export declare class LLMBlockedError extends AgentError {
    readonly reason: string;
    constructor(reason: string);
}
/** Tool execution threw an exception. */
export declare class ToolExecutionError extends AgentError {
    readonly toolName: string;
    constructor(toolName: string, cause: string);
}
/** MCP JSON-RPC error response. */
export declare class MCPRequestError extends AgentError {
    readonly code: number;
    constructor(code: number, message: string);
}
/** MCP client not connected. */
export declare class MCPConnectionError extends AgentError {
    constructor(message?: string);
}
/** MCP request timed out. */
export declare class MCPTimeoutError extends AgentError {
    readonly method: string;
    constructor(method: string);
}
/** Missing required configuration. */
export declare class ConfigError extends AgentError {
    constructor(message: string);
}
/** Duplicate registration (tool, hook, skill). */
export declare class DuplicateRegistrationError extends AgentError {
    readonly itemName: string;
    constructor(type: string, name: string);
}
/** Wrap an unknown error with a context message. */
export declare function wrapError(context: string, err: unknown): AgentError;
//# sourceMappingURL=errors.d.ts.map