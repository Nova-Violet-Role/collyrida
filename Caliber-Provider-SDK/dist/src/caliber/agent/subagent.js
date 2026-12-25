// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export class DefaultSubagentRunner {
    createLoop;
    constructor(createLoop) {
        this.createLoop = createLoop;
    }
    async spawn(config) {
        const controller = new AbortController();
        let onParentAbort;
        if (config.abort) {
            if (config.abort.aborted) {
                controller.abort();
            }
            else {
                onParentAbort = () => controller.abort();
                config.abort.addEventListener("abort", onParentAbort, { once: true });
            }
        }
        let timeoutId;
        if (config.timeout) {
            timeoutId = setTimeout(() => controller.abort(), config.timeout);
        }
        try {
            const loop = this.createLoop(config);
            const sessionId = `sub:${config.parentSessionId}:${Date.now().toString(36)}`;
            const result = await loop.run(config.task, sessionId, { abort: controller.signal });
            return this.toSubagentResult(result);
        }
        finally {
            if (timeoutId !== undefined)
                clearTimeout(timeoutId);
            if (config.abort && onParentAbort) {
                config.abort.removeEventListener("abort", onParentAbort);
            }
        }
    }
    async spawnParallel(configs) {
        return Promise.all(configs.map((c) => this.spawn(c)));
    }
    toSubagentResult(result) {
        return {
            success: result.success,
            output: result.output,
            tokenUsage: result.totalTokens,
            iterations: result.iterations,
        };
    }
}
//# sourceMappingURL=subagent.js.map