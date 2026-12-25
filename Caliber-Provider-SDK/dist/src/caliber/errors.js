// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// Typed error hierarchy — catch by class, not by message string.
//
// Message formats are load-bearing: the retry tests pin the paren
// shape, so every string below is exact.
/** Base class for all agent errors. */
export class AgentError extends Error {
    constructor(message) {
        super(message);
        this.name = "AgentError";
    }
}
/** LLM HTTP request failed (429, 500, etc.). */
export class LLMRequestError extends AgentError {
    statusCode;
    responseBody;
    retryAfterMs;
    constructor(statusCode, responseBody, retryAfterMs) {
        super(`LLM request failed (${statusCode}): ${responseBody}`);
        this.name = "LLMRequestError";
        this.statusCode = statusCode;
        this.responseBody = responseBody;
        if (retryAfterMs !== undefined) {
            this.retryAfterMs = retryAfterMs;
        }
    }
}
/** Parse a Retry-After header value (delay-seconds or HTTP-date) to ms. */
export function parseRetryAfterMs(value, now = Date.now()) {
    if (value === null || value === undefined)
        return undefined;
    const trimmed = value.trim();
    if (trimmed === "")
        return undefined;
    if (/^\d+$/.test(trimmed)) {
        return Number.parseInt(trimmed, 10) * 1000;
    }
    const dateMs = Date.parse(trimmed);
    if (Number.isNaN(dateMs))
        return undefined;
    return Math.max(0, dateMs - now);
}
/** LLM response body is null — streaming not supported. */
export class LLMStreamError extends AgentError {
    constructor(message = "Response body is null — streaming not supported") {
        super(message);
        this.name = "LLMStreamError";
    }
}
/** LLM call blocked by hook. */
export class LLMBlockedError extends AgentError {
    reason;
    constructor(reason) {
        super(`LLM call blocked: ${reason}`);
        this.name = "LLMBlockedError";
        this.reason = reason;
    }
}
/** Tool execution threw an exception. */
export class ToolExecutionError extends AgentError {
    toolName;
    constructor(toolName, cause) {
        super(`Tool "${toolName}" failed: ${cause}`);
        this.name = "ToolExecutionError";
        this.toolName = toolName;
    }
}
/** MCP JSON-RPC error response. */
export class MCPRequestError extends AgentError {
    code;
    constructor(code, message) {
        super(`MCP error (${code}): ${message}`);
        this.name = "MCPRequestError";
        this.code = code;
    }
}
/** MCP client not connected. */
export class MCPConnectionError extends AgentError {
    constructor(message = "MCP client not connected") {
        super(message);
        this.name = "MCPConnectionError";
    }
}
/** MCP request timed out. */
export class MCPTimeoutError extends AgentError {
    method;
    constructor(method) {
        super(`MCP request timed out: ${method}`);
        this.name = "MCPTimeoutError";
        this.method = method;
    }
}
/** Missing required configuration. */
export class ConfigError extends AgentError {
    constructor(message) {
        super(message);
        this.name = "ConfigError";
    }
}
/** Duplicate registration (tool, hook, skill). */
export class DuplicateRegistrationError extends AgentError {
    itemName;
    constructor(type, name) {
        super(`${type} "${name}" is already registered`);
        this.name = "DuplicateRegistrationError";
        this.itemName = name;
    }
}
/** Wrap an unknown error with a context message. */
export function wrapError(context, err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new AgentError(`${context}: ${msg}`);
}
//# sourceMappingURL=errors.js.map