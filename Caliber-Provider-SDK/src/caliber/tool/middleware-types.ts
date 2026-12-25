// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Tool, ToolCall, ToolResult, ToolContext } from "./types.ts"

export interface MiddlewareContext {
  readonly toolCall: ToolCall
  readonly tool: Tool
  readonly toolContext: ToolContext
}

export type MiddlewareResult =
  | { readonly action: "continue" }
  | { readonly action: "block"; readonly reason: string }
  | { readonly action: "modify"; readonly args: Record<string, unknown> }

export interface Middleware {
  readonly name: string
  before?(ctx: MiddlewareContext): Promise<MiddlewareResult>
  after?(
    ctx: MiddlewareContext & { readonly result: ToolResult }
  ): Promise<ToolResult>
}

export interface ToolMiddlewarePipeline {
  runBefore(ctx: MiddlewareContext): Promise<MiddlewareResult>
  runAfter(ctx: MiddlewareContext, result: ToolResult): Promise<ToolResult>
}
