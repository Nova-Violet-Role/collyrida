// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { parseSSEStream } from "../llm/sse-parser.js";
import { LLMStreamError } from "../errors.js";
function mapFinishReason(reason) {
    switch (reason) {
        case "stop":
            return "stop";
        case "tool_calls":
            return "tool_calls";
        case "length":
            return "length";
        default:
            return "error";
    }
}
export class OpenAIStreamParser {
    async *parse(body) {
        const pendingToolCalls = new Map();
        const reasoning = { text: "" };
        let finishReason = "stop";
        let finishEmitted = false;
        for await (const data of parseSSEStream(body)) {
            let chunk;
            try {
                chunk = JSON.parse(data);
            }
            catch {
                continue;
            }
            if (chunk.error !== undefined && chunk.error !== null) {
                const message = typeof chunk.error === "string"
                    ? chunk.error
                    : (chunk.error.message ?? "provider stream error");
                throw new LLMStreamError(message);
            }
            yield* this.processChunkDelta(chunk, pendingToolCalls, reasoning);
            const choice = chunk.choices?.[0];
            if (choice?.finish_reason) {
                finishReason = choice.finish_reason;
            }
            if (chunk.usage) {
                finishEmitted = true;
                yield {
                    type: "finish",
                    reason: mapFinishReason(finishReason),
                    usage: {
                        inputTokens: chunk.usage.prompt_tokens ?? 0,
                        outputTokens: chunk.usage.completion_tokens ?? 0,
                    },
                };
            }
        }
        if (!finishEmitted) {
            yield {
                type: "finish",
                reason: mapFinishReason(finishReason),
                usage: { inputTokens: 0, outputTokens: 0 },
            };
        }
    }
    *processChunkDelta(chunk, toolCalls, reasoning) {
        const choice = chunk.choices?.[0];
        if (!choice?.delta)
            return;
        if (choice.delta.reasoning_content) {
            reasoning.text += choice.delta.reasoning_content;
            yield { type: "reasoning-delta", text: choice.delta.reasoning_content };
        }
        if (choice.delta.reasoning) {
            reasoning.text += choice.delta.reasoning;
            yield { type: "reasoning-delta", text: choice.delta.reasoning };
        }
        if (typeof choice.delta.content === "string") {
            if (choice.delta.content) {
                yield { type: "text-delta", text: choice.delta.content };
            }
        }
        else if (Array.isArray(choice.delta.content)) {
            const text = choice.delta.content
                .map((part) => (typeof part?.text === "string" ? part.text : ""))
                .join("");
            if (text) {
                yield { type: "text-delta", text };
            }
        }
        if (choice.delta.refusal) {
            yield { type: "text-delta", text: choice.delta.refusal };
        }
        if (choice.delta.tool_calls) {
            for (const tc of choice.delta.tool_calls) {
                if (tc.id) {
                    toolCalls.set(tc.index, {
                        id: tc.id,
                        name: tc.function?.name ?? "",
                        args: tc.function?.arguments ?? "",
                    });
                    yield {
                        type: "tool-call-start",
                        id: tc.id,
                        name: tc.function?.name ?? "",
                    };
                }
                else {
                    const state = toolCalls.get(tc.index);
                    if (state && tc.function?.arguments) {
                        state.args += tc.function.arguments;
                        yield {
                            type: "tool-call-delta",
                            id: state.id,
                            args: tc.function.arguments,
                        };
                    }
                }
            }
        }
        if (choice.finish_reason) {
            for (const [, state] of toolCalls) {
                let args = {};
                try {
                    const parsed = JSON.parse(state.args || "{}");
                    if (parsed !== null &&
                        typeof parsed === "object" &&
                        !Array.isArray(parsed)) {
                        args = parsed;
                    }
                }
                catch {
                    // malformed args — keep empty
                }
                yield { type: "tool-call", id: state.id, name: state.name, args };
            }
            toolCalls.clear();
            if (reasoning.text) {
                yield { type: "reasoning", text: reasoning.text };
                reasoning.text = "";
            }
        }
    }
}
//# sourceMappingURL=openai-stream-parser.js.map