// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// LLM communication protocol types.
import type { JsonSchema } from "../schema/types.js"

export interface TextContent {
  readonly type: "text"
  readonly text: string
}

export interface ImageContent {
  readonly type: "image_url"
  readonly image_url: { readonly url: string }
}

export interface ToolCallContent {
  readonly type: "tool_call"
  readonly id: string
  readonly name: string
  readonly args: Record<string, unknown>
}

export type ContentPart = TextContent | ToolCallContent
export type UserContentPart = TextContent | ImageContent
export type UserContent = string | readonly UserContentPart[]

export type Message =
  | { readonly role: "system"; readonly content: string }
  | { readonly role: "user"; readonly content: UserContent }
  | { readonly role: "assistant"; readonly content: readonly ContentPart[] }
  | {
      readonly role: "tool"
      readonly toolCallId: string
      readonly content: string
      readonly isError?: boolean
    }

export type StreamEvent =
  | { readonly type: "text-delta"; readonly text: string }
  | {
      readonly type: "tool-call-start"
      readonly id: string
      readonly name: string
    }
  | { readonly type: "tool-call-delta"; readonly id: string; readonly args: string }
  | {
      readonly type: "tool-call"
      readonly id: string
      readonly name: string
      readonly args: Record<string, unknown>
    }
  | {
      readonly type: "finish"
      readonly reason: FinishReason
      readonly usage: Usage
    }
  | { readonly type: "reasoning-delta"; readonly text: string }
  | { readonly type: "reasoning"; readonly text: string }

export type FinishReason = "stop" | "tool_calls" | "length" | "error"

export interface Usage {
  readonly inputTokens: number
  readonly outputTokens: number
}

export interface LLMRequest {
  readonly model: string
  readonly systemPrompt: string
  readonly messages: readonly Message[]
  readonly tools?: readonly LLMToolDefinition[]
  readonly temperature?: number
  readonly maxTokens?: number
}

export interface LLMToolDefinition {
  readonly name: string
  readonly description: string
  readonly parameters: JsonSchema
}

/** Streamable LLM response — iterate for events, await for final result */
export interface LLMStream {
  [Symbol.asyncIterator](): AsyncIterator<StreamEvent>
  readonly usage: Promise<Usage>
  readonly finishReason: Promise<FinishReason>
}

/** Provider-agnostic LLM adapter — implement per provider */
export interface LLMAdapter {
  stream(request: LLMRequest): Promise<LLMStream>
}
