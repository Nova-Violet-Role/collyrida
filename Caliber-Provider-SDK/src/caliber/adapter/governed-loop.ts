// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/**
 * The governed agentic loop: the loop runtime with every turn
 * paced, observed and settled by the governor.
 *
 * @module
 */

import {
  AgenticLoop,
  DefaultContextBuilder,
  DefaultHookManager,
  DefaultToolExecutor,
  DefaultToolRegistry,
  type AgentConfig,
  type Compactor,
  type ContextBuilder,
  type HookManager,
  type LLMAdapter,
  type LLMStream,
  type LoopEvent,
  type MCPClient,
  type MemoryStore,
  type Pruner,
  type RunnableLoop,
  type SkillDetector,
  type SkillLoader,
  type SkillRegistry,
  type StorageBackend,
  type SubagentRunner,
  type TokenEstimator,
  type ToolExecutor,
  type ToolRegistry,
} from "@awesome-agent/agent-core"
import { GovernedLLMAdapter, type GovernedCaliber } from "./governed-llm-adapter.ts"
import { RETRYABLE_STATUSES, RetryLLMAdapter } from "../llm/retry-adapter.ts"
import type { Tin } from "../types.ts"

/**
 * The loop composition for the awesome-agent-sdk merge (RRD-12).
 *
 * The loop is assembled user-side with a governed `llm`: the inner
 * adapter wrapped in `GovernedLLMAdapter`, with `RetryLLMAdapter`
 * OUTSIDE, every attempt paces and reports (RRD-5), the retry
 * predicate reads `.status` and `.statusCode` because the default
 * message matcher never fires on real adapter errors (RRD-5-AMENDED),
 * either listed field retries (`isRetryableNew_iff` in
 * `proofs/CaliberGovernedAdapter.lean`), and the retry set is the
 * union of the governor's loss set and the adapter's 500 (RRD-6).
 *
 * Every other loop service is caller-supplied with awesome defaults
 * only when absent, and the default executor is built from the
 * supplied-or-default registry, so a caller-provided tool is always
 * executable. Nothing here invents a default the core does not have.
 *
 * Unlike the seam, this module imports `@awesome-agent/agent-core` at
 * runtime: composition, not structure. It ships user-side (and as the
 * provider's optional loop entry); the engine and the seam stay
 * dependency-free.
 */

export interface GovernedLoopOptions {
  // Governed seam (required).
  readonly inner: LLMAdapter
  readonly caliber: GovernedCaliber
  readonly scope: string
  readonly flow: string
  readonly agent: AgentConfig
  readonly tin?: Tin
  readonly estimateCost?: number
  readonly maxRetries?: number
  // Loop composition: caller-supplied services win, awesome defaults
  // fill the rest. Mirrors LoopConfig minus `llm`, which is governed.
  readonly tools?: ToolRegistry
  readonly executor?: ToolExecutor
  readonly hooks?: HookManager
  readonly context?: ContextBuilder
  readonly pruner?: Pruner
  readonly compactor?: Compactor
  readonly skills?: SkillRegistry
  readonly skillDetector?: SkillDetector
  readonly skillLoader?: SkillLoader
  readonly subagentRunner?: SubagentRunner
  readonly memory?: MemoryStore
  readonly storage?: StorageBackend
  readonly mcpClients?: readonly MCPClient[]
  readonly tokenEstimator?: TokenEstimator
  readonly maxContextTokens?: number
  readonly prunePreserveLastN?: number
  readonly memoryMaxResults?: number
  readonly planMode?: boolean
  readonly approvedPlan?: string
  readonly toolExtensions?: Readonly<Record<string, unknown>>
  readonly onEvent?: (event: LoopEvent) => void
}

/** Retryable statuses: the shared set, the governor's loss set plus the adapter's 500. */
const RETRYABLE = new Set(RETRYABLE_STATUSES)

const isRetryable = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false
  if (
    "status" in error &&
    typeof error.status === "number" &&
    RETRYABLE.has(error.status)
  ) {
    return true
  }
  if (
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    RETRYABLE.has(error.statusCode)
  ) {
    return true
  }
  return false
}

/**
 * The single typed boundary between the structural seam and the loop.
 * The seam yields the inner adapter's events unchanged, so its
 * unknown-typed iterator is the LLM event iterator; this wrapper only
 * names that fact for the type checker, once, instead of threading
 * awesome types through the dependency-free seam.
 */
class GovernedLoopLLMAdapter implements LLMAdapter {
  constructor(private readonly governed: GovernedLLMAdapter) {}

  async stream(request: unknown): Promise<LLMStream> {
    return (await this.governed.stream(request)) as LLMStream
  }
}

/** Assemble the governed agentic loop: every turn paced, observed and settled. */
export function createGovernedLoop(options: GovernedLoopOptions): RunnableLoop {
  const {
    inner,
    caliber,
    scope,
    flow,
    agent,
    tin = "bulk",
    estimateCost,
    maxRetries = 3,
    tools = new DefaultToolRegistry(),
    executor = new DefaultToolExecutor(tools),
    hooks = new DefaultHookManager(),
    context = new DefaultContextBuilder(),
    pruner,
    compactor,
    skills,
    skillDetector,
    skillLoader,
    subagentRunner,
    memory,
    storage,
    mcpClients,
    tokenEstimator,
    maxContextTokens,
    prunePreserveLastN,
    memoryMaxResults,
    planMode,
    approvedPlan,
    toolExtensions,
    onEvent,
  } = options
  const governed = new GovernedLLMAdapter(inner, { caliber, scope, flow, tin, estimateCost })
  // Our retry adapter (proved in CaliberRetry.lean), not agent-core's: ours
  // honors retryAfterMs, theirs ignores it. The cast is the same single
  // boundary this file already uses above: retry returns the inner stream
  // verbatim and creates no events, so the variant gap (our StreamEvent adds
  // reasoning-delta/reasoning) is carried, never created, here.
  const retrying = new RetryLLMAdapter(new GovernedLoopLLMAdapter(governed), {
    maxRetries,
    isRetryable,
  }) as unknown as LLMAdapter
  return new AgenticLoop({
    llm: retrying,
    agent,
    tools,
    executor,
    hooks,
    context,
    pruner,
    compactor,
    skills,
    skillDetector,
    skillLoader,
    subagentRunner,
    memory,
    storage,
    mcpClients,
    tokenEstimator,
    maxContextTokens,
    prunePreserveLastN,
    memoryMaxResults,
    planMode,
    approvedPlan,
    toolExtensions,
    onEvent,
  })
}
