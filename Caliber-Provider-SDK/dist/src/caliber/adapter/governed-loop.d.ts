import { type AgentConfig, type LLMAdapter, type RunnableLoop } from "@awesome-agent/agent-core";
import { type GovernedCaliber } from "./governed-llm-adapter";
import type { Tin } from "../types";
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
    readonly inner: LLMAdapter;
    readonly caliber: GovernedCaliber;
    readonly scope: string;
    readonly flow: string;
    readonly agent: AgentConfig;
    readonly tin?: Tin;
    readonly estimateCost?: number;
    readonly maxRetries?: number;
}
export declare function createGovernedLoop(options: GovernedLoopOptions): RunnableLoop;
//# sourceMappingURL=governed-loop.d.ts.map