// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { parseSSEStream } from "../llm/sse-parser.js";
function mapStopReason(reason) {
    switch (reason) {
        case "end_turn":
            return "stop";
        case "tool_use":
            return "tool_calls";
        case "max_tokens":
            return "length";
        default:
            return "error";
    }
}
export class AnthropicStreamParser {
    async *parse(body) {
        const pendingToolCalls = new Map();
        const pendingThinking = new Map();
        let stopReason;
        let totalInputTokens = 0;
        let totalOutputTokens = 0;
        for await (const data of parseSSEStream(body)) {
            let event;
            try {
                event = JSON.parse(data);
            }
            catch {
                continue;
            }
            switch (event.type) {
                case "message_start": {
                    if (event.message?.usage) {
                        totalInputTokens += event.message.usage.input_tokens;
                        totalOutputTokens += event.message.usage.output_tokens;
                    }
                    break;
                }
                case "content_block_start": {
                    const block = event.content_block;
                    const index = event.index ?? 0;
                    if (block?.type === "tool_use" && block.id && block.name !== null && block.name !== undefined) {
                        pendingToolCalls.set(index, {
                            id: block.id,
                            name: block.name,
                            args: "",
                        });
                        yield { type: "tool-call-start", id: block.id, name: block.name };
                    }
                    else if (block?.type === "thinking") {
                        pendingThinking.set(index, "");
                    }
                    break;
                }
                case "content_block_delta": {
                    const delta = event.delta;
                    if (!delta)
                        break;
                    if (delta.type === "text_delta" && delta.text) {
                        yield { type: "text-delta", text: delta.text };
                    }
                    if (delta.type === "thinking_delta" && delta.thinking) {
                        const index = event.index ?? 0;
                        const acc = (pendingThinking.get(index) ?? "") + delta.thinking;
                        pendingThinking.set(index, acc);
                        yield { type: "reasoning-delta", text: delta.thinking };
                    }
                    if (delta.type === "input_json_delta" && delta.partial_json) {
                        const index = event.index ?? 0;
                        const state = pendingToolCalls.get(index);
                        if (state) {
                            state.args += delta.partial_json;
                            yield { type: "tool-call-delta", id: state.id, args: delta.partial_json };
                        }
                    }
                    break;
                }
                case "content_block_stop": {
                    const index = event.index ?? 0;
                    const state = pendingToolCalls.get(index);
                    if (state) {
                        let args = {};
                        try {
                            args = JSON.parse(state.args || "{}");
                        }
                        catch {
                            // malformed args — keep empty
                        }
                        yield { type: "tool-call", id: state.id, name: state.name, args };
                        pendingToolCalls.delete(index);
                    }
                    const thinking = pendingThinking.get(index);
                    if (thinking !== undefined) {
                        yield { type: "reasoning", text: thinking };
                        pendingThinking.delete(index);
                    }
                    break;
                }
                case "message_delta": {
                    if (event.delta?.stop_reason) {
                        stopReason = event.delta.stop_reason;
                    }
                    if (event.usage) {
                        totalOutputTokens += event.usage.output_tokens;
                    }
                    break;
                }
                case "message_stop": {
                    yield {
                        type: "finish",
                        reason: mapStopReason(stopReason),
                        usage: {
                            inputTokens: totalInputTokens,
                            outputTokens: totalOutputTokens,
                        },
                    };
                    break;
                }
            }
        }
    }
}
//# sourceMappingURL=anthropic-stream-parser.js.map