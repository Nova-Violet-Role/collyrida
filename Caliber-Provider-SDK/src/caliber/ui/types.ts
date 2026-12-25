// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// UI-facing types — mirrors the wire protocol from the loop core.
// Intentionally decoupled: this area never imports from the loop.
export type ToolContentBlock =
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "image"
      readonly url: string
      readonly resourceId?: string
    }

export type LoopPhase =
  | "idle"
  | "gathering"
  | "planning"
  | "thinking"
  | "executing"
  | "verifying"
  | "done"
  | "error"

export type LoopEvent =
  | { readonly type: "phase:change"; readonly from: LoopPhase; readonly to: LoopPhase }
  | { readonly type: "text:delta"; readonly text: string }
  | { readonly type: "reasoning:delta"; readonly text: string }
  | {
      readonly type: "tool:start"
      readonly callId: string
      readonly name: string
      readonly args: Record<string, unknown>
    }
  | {
      readonly type: "tool:end"
      readonly callId: string
      readonly result: Readonly<{
        success: boolean
        content: string | readonly ToolContentBlock[]
      }>
    }
  | {
      readonly type: "tool:progress"
      readonly callId: string
      readonly progress: number
      readonly total?: number
      readonly message?: string
    }
  | {
      readonly type: "iteration:end"
      readonly iteration: number
      readonly usage: Readonly<{ input: number; output: number }>
    }
  | { readonly type: "plan:ready"; readonly plan: string }
  | { readonly type: "done"; readonly result: LoopResultSummary }
  | { readonly type: "error"; readonly error: string }

export interface LoopResultSummary {
  readonly success: boolean
  readonly output: string
  readonly iterations: number
  readonly totalTokens: Readonly<{ input: number; output: number }>
  readonly finishReason: string
}

export type MessagePartStatus = "streaming" | "complete" | "error"

export interface TextPart {
  readonly type: "text"
  readonly text: string
  readonly status: MessagePartStatus
}

export interface ToolCallPart {
  readonly type: "tool-call"
  readonly callId: string
  readonly toolName: string
  readonly args: Record<string, unknown>
  readonly status: "pending" | "running" | "success" | "error"
  readonly result?: string
  readonly progress?: number
  readonly total?: number
  readonly progressMessage?: string
}

export interface PlanPart {
  readonly type: "plan"
  readonly plan: string
}

export interface CustomPart {
  readonly type: "custom"
  readonly kind: string
  readonly data: unknown
}

export interface ReasoningPart {
  readonly type: "reasoning"
  readonly text: string
  readonly status: MessagePartStatus
}

export type MessagePart = TextPart | ReasoningPart | ToolCallPart | PlanPart | CustomPart

export type MessageRole = "user" | "assistant"

export interface UIMessage {
  readonly id: string
  readonly role: MessageRole
  readonly parts: readonly MessagePart[]
  readonly createdAt: number
}

export type ChatStatus =
  | "idle"
  | "connecting"
  | "streaming"
  | "tool-executing"
  | "error"

export interface ChatState {
  readonly status: ChatStatus
  readonly messages: readonly UIMessage[]
  readonly phase: LoopPhase
  readonly error: string | null
  readonly usage: Readonly<{ input: number; output: number }>
  readonly iterations: number
}

export interface PartResolver {
  resolve(event: LoopEvent): CustomPart | null
}
