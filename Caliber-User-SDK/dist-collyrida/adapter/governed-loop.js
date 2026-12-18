import { AgenticLoop, DefaultContextBuilder, DefaultHookManager, DefaultToolExecutor, DefaultToolRegistry, RetryLLMAdapter, } from "@awesome-agent/agent-core";
import { GovernedLLMAdapter } from "./governed-llm-adapter";
/** Retryable statuses: the governor's loss set plus the adapter's 500. */
const RETRYABLE = new Set([429, 500, 503, 504, 529]);
const isRetryable = (error) => {
    if (typeof error !== "object" || error === null)
        return false;
    if (!("status" in error) || typeof error.status !== "number")
        return false;
    return RETRYABLE.has(error.status);
};
/**
 * The single typed boundary between the structural seam and the loop.
 * The seam yields the inner adapter's events unchanged, so its
 * unknown-typed iterator is the LLM event iterator; this wrapper only
 * names that fact for the type checker, once, instead of threading
 * awesome types through the dependency-free seam.
 */
class GovernedLoopLLMAdapter {
    governed;
    constructor(governed) {
        this.governed = governed;
    }
    async stream(request) {
        return (await this.governed.stream(request));
    }
}
export function createGovernedLoop(options) {
    const { inner, caliber, scope, flow, agent, tin = "bulk", estimateCost, maxRetries = 3, tools = new DefaultToolRegistry(), executor = new DefaultToolExecutor(tools), hooks = new DefaultHookManager(), context = new DefaultContextBuilder(), pruner, compactor, skills, skillDetector, skillLoader, subagentRunner, memory, storage, mcpClients, tokenEstimator, maxContextTokens, prunePreserveLastN, memoryMaxResults, planMode, approvedPlan, toolExtensions, onEvent, } = options;
    const governed = new GovernedLLMAdapter(inner, { caliber, scope, flow, tin, estimateCost });
    const retrying = new RetryLLMAdapter(new GovernedLoopLLMAdapter(governed), { maxRetries, isRetryable });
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
    });
}
//# sourceMappingURL=governed-loop.js.map