// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Parses Anthropic SSE stream events into StreamEvents
import type { StreamEvent, FinishReason } from "../llm/types.js"
import { parseSSEStream } from "../llm/sse-parser.js"

interface AnthropicEvent {
  readonly type: string
  readonly index?: number
  readonly content_block?: {
    readonly type: string
    readonly id?: string
    readonly name?: string
    readonly input?: Record<string, unknown>
  }
  readonly delta?: {
    readonly type: string
    readonly text?: string
    readonly thinking?: string
    readonly partial_json?: string
    readonly stop_reason?: string
  }
  readonly message?: {
    readonly usage?: { readonly input_tokens: number; readonly output_tokens: number }
    readonly stop_reason?: string
  }
  readonly usage?: {
    readonly input_tokens: number
    readonly output_tokens: number
  }
}

function mapStopReason(reason: string | undefined): FinishReason {
  switch (reason) {
    case "end_turn":
      return "stop"
    case "tool_use":
      return "tool_calls"
    case "max_tokens":
      return "length"
    default:
      return "error"
  }
}

export class AnthropicStreamParser {
  async *parse(body: ReadableStream<Uint8Array>): AsyncIterable<StreamEvent> {
    const pendingToolCalls = new Map<number, { id: string; name: string; args: string }>()
    const pendingThinking = new Map<number, string>()
    let stopReason: string | undefined
    let totalInputTokens = 0
    let totalOutputTokens = 0

    for await (const data of parseSSEStream(body)) {
      let event: AnthropicEvent
      try {
        event = JSON.parse(data)
      } catch {
        continue
      }

      switch (event.type) {
        case "message_start": {
          if (event.message?.usage) {
            totalInputTokens += event.message.usage.input_tokens
            totalOutputTokens += event.message.usage.output_tokens
          }
          break
        }

        case "content_block_start": {
          const block = event.content_block
          const index = event.index ?? 0
          if (block?.type === "tool_use" && block.id && block.name !== null && block.name !== undefined) {
            pendingToolCalls.set(index, {
              id: block.id,
              name: block.name,
              args: "",
            })
            yield { type: "tool-call-start", id: block.id, name: block.name }
          } else if (block?.type === "thinking") {
            pendingThinking.set(index, "")
          }
          break
        }

        case "content_block_delta": {
          const delta = event.delta
          if (!delta) break

          if (delta.type === "text_delta" && delta.text) {
            yield { type: "text-delta", text: delta.text }
          }

          if (delta.type === "thinking_delta" && delta.thinking) {
            const index = event.index ?? 0
            const acc = (pendingThinking.get(index) ?? "") + delta.thinking
            pendingThinking.set(index, acc)
            yield { type: "reasoning-delta", text: delta.thinking }
          }

          if (delta.type === "input_json_delta" && delta.partial_json) {
            const index = event.index ?? 0
            const state = pendingToolCalls.get(index)
            if (state) {
              state.args += delta.partial_json
              yield { type: "tool-call-delta", id: state.id, args: delta.partial_json }
            }
          }
          break
        }

        case "content_block_stop": {
          const index = event.index ?? 0
          const state = pendingToolCalls.get(index)
          if (state) {
            let args: Record<string, unknown> = {}
            try {
              args = JSON.parse(state.args || "{}")
            } catch {
              // malformed args — keep empty
            }
            yield { type: "tool-call", id: state.id, name: state.name, args }
            pendingToolCalls.delete(index)
          }
          const thinking = pendingThinking.get(index)
          if (thinking !== undefined) {
            yield { type: "reasoning", text: thinking }
            pendingThinking.delete(index)
          }
          break
        }

        case "message_delta": {
          if (event.delta?.stop_reason) {
            stopReason = event.delta.stop_reason
          }
          if (event.usage) {
            totalOutputTokens += event.usage.output_tokens
          }
          break
        }

        case "message_stop": {
          yield {
            type: "finish" as const,
            reason: mapStopReason(stopReason),
            usage: {
              inputTokens: totalInputTokens,
              outputTokens: totalOutputTokens,
            },
          }
          break
        }
      }
    }
  }
}
