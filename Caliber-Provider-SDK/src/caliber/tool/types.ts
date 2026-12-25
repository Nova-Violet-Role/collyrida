// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Core tool data types.
import type { JsonSchema } from "../schema/types.js"

export interface Tool {
  readonly name: string
  readonly description: string
  readonly parameters: JsonSchema
  execute(
    input: Record<string, unknown>,
    context: ToolContext
  ): Promise<ToolResult>
  readonly shouldDefer?: boolean
  readonly searchHint?: string
}

export interface ToolCall {
  readonly id: string
  readonly name: string
  readonly args: Record<string, unknown>
}

export type ToolContentBlock =
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "image"
      readonly url: string
      readonly resourceId?: string
    }

export interface ToolResult {
  readonly success: boolean
  readonly content: string | readonly ToolContentBlock[]
  readonly files?: readonly ToolFile[]
  readonly metadata?: Readonly<Record<string, unknown>>
}

export function serializeToolContent(
  content: string | readonly ToolContentBlock[]
): string {
  if (typeof content === "string") return content
  return content
    .filter((b): b is Extract<ToolContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("\n")
}

export interface ToolFile {
  readonly name: string
  readonly mimeType: string
  readonly url?: string
  readonly data?: string
}

export interface ToolProgressData {
  readonly progress: number
  readonly total?: number
  readonly message?: string
}

export interface ToolContext {
  readonly sessionId: string
  readonly agentId: string
  readonly abort?: AbortSignal
  readonly extensions: Readonly<Record<string, unknown>>
  readonly emitProgress?: (data: ToolProgressData) => void
}
