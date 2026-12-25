// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Tool, ToolCall, ToolResult, ToolContext, ToolProgressData } from "./types.ts"

export interface ToolRegistry {
  register(tool: Tool): void
  get(name: string): Tool | undefined
  getAll(): readonly Tool[]
  getDeferred(): readonly Tool[]
  getNonDeferred(): readonly Tool[]
  has(name: string): boolean
}

export type OnToolProgress = (callId: string, data: ToolProgressData) => void

export interface ToolExecutor {
  execute(
    calls: readonly ToolCall[],
    context: ToolContext,
    onProgress?: OnToolProgress
  ): Promise<ToolExecutionResult>
}

export interface ToolExecutionResult {
  readonly results: ReadonlyMap<string, ToolResult>
  readonly blocked: boolean
  readonly errors: readonly ToolError[]
}

export interface ToolError {
  readonly callId: string
  readonly toolName: string
  readonly error: string
}
