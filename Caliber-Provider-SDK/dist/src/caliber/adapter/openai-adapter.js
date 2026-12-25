// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { DefaultLLMStream } from "../llm/stream.js";
import { LLMRequestError, LLMStreamError, parseRetryAfterMs } from "../errors.js";
import { OpenAIStreamParser } from "./openai-stream-parser.js";
const CHAT_COMPLETIONS_PATH = "/chat/completions";
const AUTH_SCHEME = "Bearer";
export class OpenAIAdapter {
    config;
    parser = new OpenAIStreamParser();
    constructor(config) {
        this.config = config;
    }
    async stream(request) {
        const body = this.buildBody(request);
        const headers = {
            "Content-Type": "application/json",
            ...this.config.defaultHeaders,
        };
        if (this.config.apiKey) {
            headers["Authorization"] = `${AUTH_SCHEME} ${this.config.apiKey}`;
        }
        const response = await fetch(`${this.config.baseURL}${CHAT_COMPLETIONS_PATH}`, { method: "POST", headers, body: JSON.stringify(body) });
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
        const messages = this.convertMessages(request);
        const body = {
            model: request.model,
            messages,
            stream: true,
            stream_options: { include_usage: true },
        };
        if (request.temperature !== undefined) {
            body.temperature = request.temperature;
        }
        if (request.maxTokens !== undefined) {
            body.max_tokens = request.maxTokens;
        }
        if (request.tools?.length) {
            body.tools = request.tools.map(this.convertTool);
        }
        if (this.config.extraBody) {
            Object.assign(body, this.config.extraBody);
        }
        return body;
    }
    convertMessages(request) {
        const out = [];
        if (request.systemPrompt) {
            out.push({ role: "system", content: request.systemPrompt });
        }
        for (const msg of request.messages) {
            switch (msg.role) {
                case "system":
                    out.push({ role: "system", content: msg.content });
                    break;
                case "user":
                    out.push({ role: "user", content: msg.content });
                    break;
                case "assistant": {
                    const text = msg.content
                        .filter((p) => p.type === "text")
                        .map((p) => p.text)
                        .join("");
                    const toolCalls = msg.content
                        .filter((p) => p.type === "tool_call")
                        .map((p) => ({
                        id: p.id,
                        type: "function",
                        function: { name: p.name, arguments: JSON.stringify(p.args) },
                    }));
                    const m = {
                        role: "assistant",
                        content: text || null,
                    };
                    if (toolCalls.length > 0) {
                        m.tool_calls = toolCalls;
                    }
                    out.push(m);
                    break;
                }
                case "tool":
                    out.push({
                        role: "tool",
                        tool_call_id: msg.toolCallId,
                        content: msg.content,
                    });
                    break;
            }
        }
        return out;
    }
    convertTool(tool) {
        return {
            type: "function",
            function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters,
            },
        };
    }
}
//# sourceMappingURL=openai-adapter.js.map