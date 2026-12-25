/**
 * The governed agentic loop: the loop runtime with every turn
 * paced, observed and settled by the governor.
 *
 * @module
 */
import { type AgentConfig, type Compactor, type ContextBuilder, type HookManager, type LLMAdapter, type LoopEvent, type MCPClient, type MemoryStore, type Pruner, type RunnableLoop, type SkillDetector, type SkillLoader, type SkillRegistry, type StorageBackend, type SubagentRunner, type TokenEstimator, type ToolExecutor, type ToolRegistry } from "@awesome-agent/agent-core";
import { type GovernedCaliber } from "./governed-llm-adapter.ts";
import type { Tin } from "../types.ts";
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
    readonly inner: LLMAdapter;
    readonly caliber: GovernedCaliber;
    readonly scope: string;
    readonly flow: string;
    readonly agent: AgentConfig;
    readonly tin?: Tin;
    readonly estimateCost?: number;
    readonly maxRetries?: number;
    readonly tools?: ToolRegistry;
    readonly executor?: ToolExecutor;
    readonly hooks?: HookManager;
    readonly context?: ContextBuilder;
    readonly pruner?: Pruner;
    readonly compactor?: Compactor;
    readonly skills?: SkillRegistry;
    readonly skillDetector?: SkillDetector;
    readonly skillLoader?: SkillLoader;
    readonly subagentRunner?: SubagentRunner;
    readonly memory?: MemoryStore;
    readonly storage?: StorageBackend;
    readonly mcpClients?: readonly MCPClient[];
    readonly tokenEstimator?: TokenEstimator;
    readonly maxContextTokens?: number;
    readonly prunePreserveLastN?: number;
    readonly memoryMaxResults?: number;
    readonly planMode?: boolean;
    readonly approvedPlan?: string;
    readonly toolExtensions?: Readonly<Record<string, unknown>>;
    readonly onEvent?: (event: LoopEvent) => void;
}
/** Assemble the governed agentic loop: every turn paced, observed and settled. */
export declare function createGovernedLoop(options: GovernedLoopOptions): RunnableLoop;
//# sourceMappingURL=governed-loop.d.ts.map