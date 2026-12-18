import {
  AgenticLoop,
  DefaultContextBuilder,
  DefaultHookManager,
  DefaultToolExecutor,
  DefaultToolRegistry,
  RetryLLMAdapter,
  type AgentConfig,
  type LLMAdapter,
  type LLMStream,
  type RunnableLoop,
} from "@awesome-agent/agent-core"
import { GovernedLLMAdapter, type GovernedCaliber } from "./governed-llm-adapter"
import type { Tin } from "../types"

/**
 * The loop composition for the awesome-agent-sdk merge (RRD-12).
 *
 * The loop is assembled user-side with a governed `llm`: the inner
 * adapter wrapped in `GovernedLLMAdapter`, with `RetryLLMAdapter`
 * OUTSIDE it — every attempt paces and reports (RRD-5), the retry
 * predicate reads `.status` because the default message matcher never
 * fires on real adapter errors (RRD-5-AMENDED), and the retry set is the
 * union of the governor's loss set and the adapter's 500 (RRD-6).
 * Everything else is awesome defaults.
 *
 * Unlike the seam, this module imports `@awesome-agent/agent-core` at
 * runtime: composition, not structure. It ships user-side (and as the
 * provider's optional loop entry); the engine and the seam stay
 * dependency-free.
 */

export interface GovernedLoopOptions {
  readonly inner: LLMAdapter
  readonly caliber: GovernedCaliber
  readonly scope: string
  readonly flow: string
  readonly agent: AgentConfig
  readonly tin?: Tin
  readonly estimateCost?: number
  readonly maxRetries?: number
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
  const { inner, caliber, scope, flow, agent, tin = "bulk", estimateCost, maxRetries = 3 } = options
  const governed = new GovernedLLMAdapter(inner, { caliber, scope, flow, tin, estimateCost })
  const retrying = new RetryLLMAdapter(new GovernedLoopLLMAdapter(governed), { maxRetries, isRetryable })
  const tools = new DefaultToolRegistry()
  return new AgenticLoop({
    llm: retrying,
    agent,
    tools,
    executor: new DefaultToolExecutor(tools),
    hooks: new DefaultHookManager(),
    context: new DefaultContextBuilder(),
  })
}
