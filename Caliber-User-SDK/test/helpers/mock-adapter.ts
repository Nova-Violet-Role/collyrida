// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type {
  LLMAdapter,
  LLMRequest,
  LLMStream,
  StreamEvent,
  Usage,
  FinishReason,
} from "../../src/caliber/llm/types.js"
import { DefaultLLMStream } from "../../src/caliber/llm/stream.js"

export interface MockResponse {
  readonly text?: string
  readonly reasoning?: string
  readonly toolCalls?: readonly MockToolCall[]
  readonly usage?: Usage
  readonly finishReason?: FinishReason
}

export interface MockToolCall {
  readonly id: string
  readonly name: string
  readonly args: Record<string, unknown>
}

export class MockLLMAdapter implements LLMAdapter {
  private readonly responses: MockResponse[] = []
  private callIndex = 0

  readonly requests: LLMRequest[] = []

  addResponse(response: MockResponse): this {
    this.responses.push(response)
    return this
  }

  async stream(request: LLMRequest): Promise<LLMStream> {
    this.requests.push(request)

    const response = this.responses[this.callIndex++]
    if (!response) {
      throw new Error(
        `MockLLMAdapter: no response queued at index ${this.callIndex - 1}`,
      )
    }

    return new DefaultLLMStream(MockLLMAdapter.generate(response))
  }

  private static async *generate(
    response: MockResponse,
  ): AsyncIterable<StreamEvent> {
    if (response.reasoning) {
      yield { type: "reasoning-delta", text: response.reasoning }
      yield { type: "reasoning", text: response.reasoning }
    }

    if (response.text) {
      yield { type: "text-delta", text: response.text }
    }

    if (response.toolCalls) {
      for (const tc of response.toolCalls) {
        yield { type: "tool-call", id: tc.id, name: tc.name, args: tc.args }
      }
    }

    yield {
      type: "finish",
      reason:
        response.finishReason ??
        (response.toolCalls?.length ? "tool_calls" : "stop"),
      usage: response.usage ?? { inputTokens: 0, outputTokens: 0 },
    }
  }
}
