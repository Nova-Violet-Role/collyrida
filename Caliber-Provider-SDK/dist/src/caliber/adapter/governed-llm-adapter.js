// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { RETRYABLE_STATUS } from "./caliber-adapter.js";
const statusOf = (error) => {
    if (typeof error !== "object" || error === null)
        return undefined;
    if ("status" in error && typeof error.status === "number")
        return error.status;
    if ("statusCode" in error && typeof error.statusCode === "number")
        return error.statusCode;
    return undefined;
};
// Mirrors caliber-adapter.ts `lossKind`: 429 is a rate limit, the retryable
// set is overload, anything else (notably 500) is not congestion.
const lossKind = (status) => status === 429 ? "rate-limit" : RETRYABLE_STATUS.has(status) ? "overload" : null;
const estimateOf = (request, override) => {
    if (override !== undefined)
        return Math.max(0, override);
    if (typeof request !== "object" || request === null || !("messages" in request))
        return 0;
    try {
        return Math.ceil(JSON.stringify(request.messages ?? []).length / 4);
    }
    catch {
        return 0;
    }
};
const billedOf = (usage) => {
    if (typeof usage !== "object" || usage === null)
        return undefined;
    if (!("inputTokens" in usage) || !("outputTokens" in usage))
        return undefined;
    const { inputTokens, outputTokens } = usage;
    if (typeof inputTokens === "number" && typeof outputTokens === "number") {
        return inputTokens + outputTokens;
    }
    return undefined;
};
const isFinishWithUsage = (event) => typeof event === "object" &&
    event !== null &&
    "type" in event &&
    event.type === "finish" &&
    "usage" in event;
const sleep = (ms) => ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));
/** The governed LLM adapter: pace, stream, observe, settle on the bill, forgive failures. */
export class GovernedLLMAdapter {
    inner;
    options;
    constructor(inner, options) {
        this.inner = inner;
        this.options = options;
    }
    async stream(request) {
        const { caliber, scope, flow, tin = "bulk", estimateCost } = this.options;
        const cost = estimateOf(request, estimateCost);
        const delay = await caliber.paceDelayMs(scope, tin, cost, flow);
        await sleep(delay);
        const startedAt = Date.now();
        let inner;
        try {
            inner = await this.inner.stream(request);
        }
        catch (error) {
            // The send never got headers: forgive its estimate, report what
            // the status says, settle nothing, and let the OUTER retry decide.
            await caliber.forgive(scope, flow, cost);
            const status = statusOf(error);
            const kind = status === undefined ? "overload" : lossKind(status);
            if (kind !== null)
                await caliber.onLoss(scope, kind);
            throw error;
        }
        // Headers-time, not think-time (RRD-7): the link signal prices the
        // round trip, never the model's reasoning.
        await caliber.observe(scope, Date.now() - startedAt);
        // A bare AsyncIterator is not itself iterable: drive it by hand so the
        // tap sees every event of the single allowed pass (RRD-9). The wrapper
        // is single-use like DefaultLLMStream: a second iteration throws
        // instead of silently yielding nothing.
        const source = inner[Symbol.asyncIterator]();
        let consumed = false;
        const tapped = (async function* () {
            try {
                for (;;) {
                    const next = await source.next();
                    if (next.done)
                        return;
                    if (isFinishWithUsage(next.value)) {
                        const billed = billedOf(next.value.usage);
                        if (billed !== undefined)
                            await caliber.settle(scope, flow, billed);
                    }
                    yield next.value;
                }
            }
            catch (error) {
                // Cut mid-stream: no bill arrived, so forgive the estimate and
                // settle nothing; the cut is congestion until a status says
                // otherwise.
                await caliber.forgive(scope, flow, cost);
                const status = statusOf(error);
                const kind = status === undefined ? "overload" : lossKind(status);
                if (kind !== null)
                    await caliber.onLoss(scope, kind);
                throw error;
            }
        })();
        return {
            [Symbol.asyncIterator]: () => {
                if (consumed)
                    throw new Error("GovernedLLMStream can only be iterated once");
                consumed = true;
                return tapped;
            },
            usage: inner.usage,
            finishReason: inner.finishReason,
        };
    }
}
//# sourceMappingURL=governed-llm-adapter.js.map