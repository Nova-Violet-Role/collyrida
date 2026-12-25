// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Message, LLMAdapter } from "../llm/types.ts"
import type { Compactor } from "./types.ts"
import { buildTranscript } from "./transcript.ts"

const DEFAULT_PRESERVE_LAST_N = 6
const DEFAULT_MAX_SUMMARY_TOKENS = 1024
const DEFAULT_SUMMARY_TEMPERATURE = 0.3

export interface CompactorConfig {
  readonly model?: string
  readonly preserveLastN?: number
  readonly maxSummaryTokens?: number
  readonly temperature?: number
}

export class LLMCompactor implements Compactor {
  constructor(
    private readonly llm: LLMAdapter,
    private readonly config?: CompactorConfig,
  ) {}

  async compact(messages: readonly Message[], focusHint?: string): Promise<Message[]> {
    const preserveN = this.config?.preserveLastN ?? DEFAULT_PRESERVE_LAST_N
    if (messages.length <= preserveN) {
      return [...messages]
    }

    const toCompact = preserveN === 0 ? [...messages] : messages.slice(0, -preserveN)
    const toKeep = preserveN === 0 ? [] : messages.slice(-preserveN)
    const summary = await this.summarize(toCompact, focusHint)

    return [
      { role: "system" as const, content: `[Previous conversation summary]\n${summary}` },
      ...toKeep,
    ]
  }

  private async summarize(messages: readonly Message[], focusHint?: string): Promise<string> {
    const transcript = buildTranscript(messages)
    let prompt =
      "Summarize the following conversation. " +
      "Preserve key decisions, tool results, and important context.\n\n" +
      transcript

    if (focusHint) {
      prompt += `\n\nFocus especially on: ${focusHint}`
    }

    const stream = await this.llm.stream({
      model: this.config?.model ?? "default",
      systemPrompt: "You are a conversation summarizer. Produce concise, factual summaries.",
      messages: [{ role: "user", content: prompt }],
      temperature: this.config?.temperature ?? DEFAULT_SUMMARY_TEMPERATURE,
      maxTokens: this.config?.maxSummaryTokens ?? DEFAULT_MAX_SUMMARY_TOKENS,
    })

    let text = ""
    for await (const event of stream) {
      if (event.type === "text-delta") {
        text += event.text
      }
    }
    return text
  }
}
