import {
  AgenticLoop,
  DefaultContextBuilder,
  DefaultHookManager,
  DefaultToolExecutor,
  DefaultToolRegistry,
  RetryLLMAdapter,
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
import { GovernedLLMAdapter, type GovernedCaliber } from "./governed-llm-adapter"
import type { Tin } from "../types"

/**
 * The loop composition for the awesome-agent-sdk merge (RRD-12).
 *
 * The loop is assembled user-side with a governed `llm`: the inner
 * adapter wrapped in `GovernedLLMAdapter`, with `RetryLLMAdapter`
 * OUTSIDE — every attempt paces and reports (RRD-5), the retry
 * predicate reads `.status` because the default message matcher never
 * fires on real adapter errors (RRD-5-AMENDED), and the retry set is the
 * union of the governor's loss set and the adapter's 500 (RRD-6).
 *
 * Every other loop service is caller-supplied with awesome defaults
 * only when absent — and the default executor is built from the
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

/** Retryable statuses: the governor's loss set plus the adapter's 500. */
const RETRYABLE = new Set([429, 500, 503, 504, 529])

const isRetryable = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false
  if (!("status" in error) || typeof error.status !== "number") return false
  return RETRYABLE.has(error.status)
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
  const retrying = new RetryLLMAdapter(new GovernedLoopLLMAdapter(governed), { maxRetries, isRetryable })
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
