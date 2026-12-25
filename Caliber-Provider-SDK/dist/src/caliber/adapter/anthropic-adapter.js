// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { DefaultLLMStream } from "../llm/stream.js";
import { LLMRequestError, LLMStreamError, parseRetryAfterMs } from "../errors.js";
import { AnthropicStreamParser } from "./anthropic-stream-parser.js";
const DEFAULT_BASE_URL = "https://api.anthropic.com";
const MESSAGES_PATH = "/v1/messages";
const DEFAULT_API_VERSION = "2023-06-01";
const DEFAULT_ANTHROPIC_MAX_TOKENS = 4096;
export class AnthropicAdapter {
    config;
    parser = new AnthropicStreamParser();
    constructor(config) {
        this.config = config;
    }
    async stream(request) {
        const body = this.buildBody(request);
        const baseURL = this.config.baseURL ?? DEFAULT_BASE_URL;
        const headers = {
            "Content-Type": "application/json",
            "x-api-key": this.config.apiKey,
            "anthropic-version": this.config.apiVersion ?? DEFAULT_API_VERSION,
            ...this.config.defaultHeaders,
        };
        const response = await fetch(`${baseURL}${MESSAGES_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            const text = await response.text();
            throw new LLMRequestError(response.status, text, parseRetryAfterMs(response.headers.get("retry-after")));
        }
        if (!response.body) {
            throw new LLMStreamError();
        }
        return new DefaultLLMStream(this.parser.parse(response.body));
    }
    buildBody(request) {
        const messages = this.convertMessages(request.messages);
        const body = {
            model: request.model,
            messages,
            stream: true,
            max_tokens: request.maxTokens ?? DEFAULT_ANTHROPIC_MAX_TOKENS,
        };
        const folded = this.foldSystem(request.systemPrompt, request.messages);
        if (folded !== undefined) {
            body.system = folded;
        }
        if (request.temperature !== undefined) {
            body.temperature = request.temperature;
        }
        if (request.tools?.length) {
            body.tools = request.tools.map(this.convertTool);
        }
        return body;
    }
    foldSystem(systemPrompt, messages) {
        const parts = [
            systemPrompt,
            ...messages.flatMap((m) => (m.role === "system" ? [m.content] : [])),
        ].filter((p) => p.trim() !== "");
        return parts.length > 0 ? parts.join("\n\n") : undefined;
    }
    convertMessages(messages) {
        const out = [];
        for (const msg of messages) {
            switch (msg.role) {
                case "system":
                    break;
                case "user": {
                    const content = typeof msg.content === "string"
                        ? [{ type: "text", text: msg.content }]
                        : msg.content.map((part) => part.type === "text"
                            ? { type: "text", text: part.text }
                            : {
                                type: "image",
                                source: { type: "url", url: part.image_url.url },
                            });
                    out.push({ role: "user", content });
                    break;
                }
                case "assistant": {
                    const content = [];
                    for (const part of msg.content) {
                        if (part.type === "text") {
                            content.push({ type: "text", text: part.text });
                        }
                        else if (part.type === "tool_call") {
                            content.push({
                                type: "tool_use",
                                id: part.id,
                                name: part.name,
                                input: part.args,
                            });
                        }
                    }
                    if (content.length > 0) {
                        out.push({ role: "assistant", content });
                    }
                    break;
                }
                case "tool":
                    out.push({
                        role: "user",
                        content: [
                            {
                                type: "tool_result",
                                tool_use_id: msg.toolCallId,
                                content: msg.content,
                                ...(msg.isError ? { is_error: true } : {}),
                            },
                        ],
                    });
                    break;
            }
        }
        return out;
    }
    convertTool(tool) {
        return {
            name: tool.name,
            description: tool.description,
            input_schema: tool.parameters,
        };
    }
}
//# sourceMappingURL=anthropic-adapter.js.map