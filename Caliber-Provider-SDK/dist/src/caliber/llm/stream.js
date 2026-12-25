// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export class DefaultLLMStream {
    usage;
    finishReason;
    resolveUsage;
    resolveFinishReason;
    source;
    consumed = false;
    constructor(source) {
        this.source = source;
        this.usage = new Promise((resolve) => {
            this.resolveUsage = resolve;
        });
        this.finishReason = new Promise((resolve) => {
            this.resolveFinishReason = resolve;
        });
    }
    [Symbol.asyncIterator]() {
        if (this.consumed) {
            throw new Error("LLMStream can only be iterated once");
        }
        this.consumed = true;
        return this.iterate();
    }
    async *iterate() {
        try {
            for await (const event of this.source) {
                if (event.type === "finish") {
                    this.resolveUsage(event.usage);
                    this.resolveFinishReason(event.reason);
                }
                yield event;
            }
        }
        finally {
            this.resolveUsage({ inputTokens: 0, outputTokens: 0 });
            this.resolveFinishReason("error");
        }
    }
}
//# sourceMappingURL=stream.js.map