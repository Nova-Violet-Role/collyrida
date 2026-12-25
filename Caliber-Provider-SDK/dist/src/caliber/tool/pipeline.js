// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export class MiddlewarePipeline {
    middlewares = [];
    add(middleware) {
        this.middlewares.push(middleware);
    }
    remove(name) {
        const index = this.middlewares.findIndex((m) => m.name === name);
        if (index !== -1) {
            this.middlewares.splice(index, 1);
        }
    }
    async runBefore(ctx) {
        let currentArgs = ctx.toolCall.args;
        for (const mw of this.middlewares) {
            if (!mw.before)
                continue;
            const effectiveCtx = {
                ...ctx,
                toolCall: { ...ctx.toolCall, args: currentArgs },
            };
            const result = await mw.before(effectiveCtx);
            if (result.action === "block") {
                return result;
            }
            if (result.action === "modify") {
                currentArgs = result.args;
            }
        }
        if (currentArgs !== ctx.toolCall.args) {
            return { action: "modify", args: currentArgs };
        }
        return { action: "continue" };
    }
    async runAfter(ctx, result) {
        let current = result;
        for (const mw of this.middlewares) {
            if (!mw.after)
                continue;
            current = await mw.after({ ...ctx, result: current });
        }
        return current;
    }
}
//# sourceMappingURL=pipeline.js.map