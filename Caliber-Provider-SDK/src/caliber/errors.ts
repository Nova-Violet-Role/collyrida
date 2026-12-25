// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Typed error hierarchy — catch by class, not by message string.
//
// Message formats are load-bearing: the retry tests pin the paren
// shape, so every string below is exact.

/** Base class for all agent errors. */
export class AgentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AgentError"
  }
}

/** LLM HTTP request failed (429, 500, etc.). */
export class LLMRequestError extends AgentError {
  readonly statusCode: number
  readonly responseBody: string
  readonly retryAfterMs?: number
  constructor(statusCode: number, responseBody: string, retryAfterMs?: number) {
    super(`LLM request failed (${statusCode}): ${responseBody}`)
    this.name = "LLMRequestError"
    this.statusCode = statusCode
    this.responseBody = responseBody
    if (retryAfterMs !== undefined) {
      this.retryAfterMs = retryAfterMs
    }
  }
}

/** Parse a Retry-After header value (delay-seconds or HTTP-date) to ms. */
export function parseRetryAfterMs(
  value: string | null | undefined,
  now: number = Date.now(),
): number | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === "") return undefined
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10) * 1000
  }
  const dateMs = Date.parse(trimmed)
  if (Number.isNaN(dateMs)) return undefined
  return Math.max(0, dateMs - now)
}

/** LLM response body is null — streaming not supported. */
export class LLMStreamError extends AgentError {
  constructor(message = "Response body is null — streaming not supported") {
    super(message)
    this.name = "LLMStreamError"
  }
}

/** LLM call blocked by hook. */
export class LLMBlockedError extends AgentError {
  readonly reason: string
  constructor(reason: string) {
    super(`LLM call blocked: ${reason}`)
    this.name = "LLMBlockedError"
    this.reason = reason
  }
}

/** Tool execution threw an exception. */
export class ToolExecutionError extends AgentError {
  readonly toolName: string
  constructor(toolName: string, cause: string) {
    super(`Tool "${toolName}" failed: ${cause}`)
    this.name = "ToolExecutionError"
    this.toolName = toolName
  }
}

/** MCP JSON-RPC error response. */
export class MCPRequestError extends AgentError {
  readonly code: number
  constructor(code: number, message: string) {
    super(`MCP error (${code}): ${message}`)
    this.name = "MCPRequestError"
    this.code = code
  }
}

/** MCP client not connected. */
export class MCPConnectionError extends AgentError {
  constructor(message = "MCP client not connected") {
    super(message)
    this.name = "MCPConnectionError"
  }
}

/** MCP request timed out. */
export class MCPTimeoutError extends AgentError {
  readonly method: string
  constructor(method: string) {
    super(`MCP request timed out: ${method}`)
    this.name = "MCPTimeoutError"
    this.method = method
  }
}

/** Missing required configuration. */
export class ConfigError extends AgentError {
  constructor(message: string) {
    super(message)
    this.name = "ConfigError"
  }
}

/** Duplicate registration (tool, hook, skill). */
export class DuplicateRegistrationError extends AgentError {
  readonly itemName: string
  constructor(type: string, name: string) {
    super(`${type} "${name}" is already registered`)
    this.name = "DuplicateRegistrationError"
    this.itemName = name
  }
}

/** Wrap an unknown error with a context message. */
export function wrapError(context: string, err: unknown): AgentError {
  const msg = err instanceof Error ? err.message : String(err)
  return new AgentError(`${context}: ${msg}`)
}
