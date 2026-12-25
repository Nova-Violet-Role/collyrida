// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
function countChars(messages) {
    let chars = 0;
    for (const msg of messages) {
        if (msg.role === "assistant") {
            for (const part of msg.content) {
                if (part.type === "text") {
                    chars += part.text.length;
                }
                else if (part.type === "tool_call") {
                    chars += part.id.length + part.name.length;
                    chars += JSON.stringify(part.args).length;
                }
            }
        }
        else if (msg.role === "user" && typeof msg.content !== "string") {
            for (const part of msg.content) {
                if (part.type === "text") {
                    chars += part.text.length;
                }
            }
        }
        else if (msg.role === "tool") {
            chars += msg.toolCallId.length + msg.content.length;
        }
        else {
            chars += msg.content.length;
        }
    }
    return chars;
}
export const DEFAULT_CHARS_PER_TOKEN = 4;
/** Simple heuristic: total characters / charsPerToken */
export class CharBasedEstimator {
    charsPerToken;
    constructor(charsPerToken = DEFAULT_CHARS_PER_TOKEN) {
        this.charsPerToken = charsPerToken;
    }
    estimate(messages, extra) {
        const chars = countChars(messages) + (extra?.systemChars ?? 0);
        return Math.ceil(chars / this.charsPerToken) + (extra?.imageTokens ?? 0);
    }
}
export const DEFAULT_ALPHA = 0.3;
/** Learns from real LLM usage data via Exponential Moving Average */
export class AdaptiveEstimator {
    charsPerToken;
    alpha;
    constructor(config) {
        this.charsPerToken = config?.initialCharsPerToken ?? DEFAULT_CHARS_PER_TOKEN;
        this.alpha = config?.alpha ?? DEFAULT_ALPHA;
    }
    estimate(messages, extra) {
        const chars = countChars(messages) + (extra?.systemChars ?? 0);
        return Math.ceil(chars / this.charsPerToken) + (extra?.imageTokens ?? 0);
    }
    calibrate(actualInputTokens, messages, extra) {
        const textTokens = actualInputTokens - (extra?.imageTokens ?? 0);
        if (textTokens <= 0)
            return;
        const chars = countChars(messages) + (extra?.systemChars ?? 0);
        if (chars <= 0)
            return;
        const observedRatio = chars / textTokens;
        this.charsPerToken =
            this.alpha * observedRatio + (1 - this.alpha) * this.charsPerToken;
    }
    /** Current chars-per-token ratio (for debugging/testing) */
    get currentRatio() {
        return this.charsPerToken;
    }
}
//# sourceMappingURL=estimator.js.map