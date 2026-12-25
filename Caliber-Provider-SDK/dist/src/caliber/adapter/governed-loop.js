// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
/**
 * The governed agentic loop: the loop runtime with every turn
 * paced, observed and settled by the governor.
 *
 * @module
 */
import { AgenticLoop, DefaultContextBuilder, DefaultHookManager, DefaultToolExecutor, DefaultToolRegistry, } from "@awesome-agent/agent-core";
import { GovernedLLMAdapter } from "./governed-llm-adapter.js";
import { RETRYABLE_STATUSES, RetryLLMAdapter } from "../llm/retry-adapter.js";
/** Retryable statuses: the shared set, the governor's loss set plus the adapter's 500. */
const RETRYABLE = new Set(RETRYABLE_STATUSES);
const isRetryable = (error) => {
    if (typeof error !== "object" || error === null)
        return false;
    if ("status" in error &&
        typeof error.status === "number" &&
        RETRYABLE.has(error.status)) {
        return true;
    }
    if ("statusCode" in error &&
        typeof error.statusCode === "number" &&
        RETRYABLE.has(error.statusCode)) {
        return true;
    }
    return false;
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
/** Assemble the governed agentic loop: every turn paced, observed and settled. */
export function createGovernedLoop(options) {
    const { inner, caliber, scope, flow, agent, tin = "bulk", estimateCost, maxRetries = 3, tools = new DefaultToolRegistry(), executor = new DefaultToolExecutor(tools), hooks = new DefaultHookManager(), context = new DefaultContextBuilder(), pruner, compactor, skills, skillDetector, skillLoader, subagentRunner, memory, storage, mcpClients, tokenEstimator, maxContextTokens, prunePreserveLastN, memoryMaxResults, planMode, approvedPlan, toolExtensions, onEvent, } = options;
    const governed = new GovernedLLMAdapter(inner, { caliber, scope, flow, tin, estimateCost });
    // Our retry adapter (proved in CaliberRetry.lean), not agent-core's: ours
    // honors retryAfterMs, theirs ignores it. The cast is the same single
    // boundary this file already uses above: retry returns the inner stream
    // verbatim and creates no events, so the variant gap (our StreamEvent adds
    // reasoning-delta/reasoning) is carried, never created, here.
    const retrying = new RetryLLMAdapter(new GovernedLoopLLMAdapter(governed), {
        maxRetries,
        isRetryable,
    });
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