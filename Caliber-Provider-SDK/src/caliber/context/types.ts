// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Context contracts (estimation slice plus prompt-assembly, pruning, and
// compaction contracts).
import type { Message } from "../llm/types.js"

/** Additive estimate inputs the message list cannot carry. */
export interface EstimateExtras {
  readonly systemChars?: number
  readonly imageTokens?: number
}

/** Strategy for estimating token counts before sending to LLM */
export interface TokenEstimator {
  /** Estimate total tokens for a set of messages */
  estimate(messages: readonly Message[], extra?: EstimateExtras): number
  /** Optional: learn from actual LLM usage to improve future estimates */
  calibrate?(
    actualInputTokens: number,
    messages: readonly Message[],
    extra?: EstimateExtras
  ): void
}

export interface SystemPromptConfig {
  readonly basePrompt: string
  readonly agentPrompt?: string
  readonly skillPrompts?: readonly SkillPromptEntry[]
  readonly memorySections?: readonly MemorySection[]
  readonly dynamicSections?: readonly DynamicSection[]
}

export interface MemorySection {
  readonly key: string
  readonly content: string
  readonly relevance: number
}

export interface SkillPromptEntry {
  readonly skillName: string
  readonly content: string
  readonly priority?: number
}

export interface DynamicSection {
  readonly key: string
  readonly label: string
  readonly content: string
}

export interface ContextBuilder {
  build(config: SystemPromptConfig): string
}

export interface PruneConfig {
  readonly maxTokens: number
  readonly preserveSystemPrompt: boolean
  readonly preserveLastN?: number
}

export interface Pruner {
  prune(messages: readonly Message[], config: PruneConfig): Message[]
  shouldPrune(messages: readonly Message[], maxTokens: number): boolean
}

export interface Compactor {
  compact(messages: readonly Message[], focusHint?: string): Promise<Message[]>
}
