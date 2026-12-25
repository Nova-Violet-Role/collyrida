// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { HookEvent } from "../hook/types.js";
import { LLMBlockedError } from "../errors.js";
export async function thinkPhase(config, emit, systemPrompt, messages, state, sessionId, forceNoTools = false, abort) {
    const { llm, agent, hooks, tools } = config;
    const maxSteps = agent.maxSteps ?? state.maxIterations;
    const toolDefs = !forceNoTools && state.iteration <= maxSteps
        ? tools.getAll().map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
        }))
        : [];
    let request = {
        model: agent.model ?? "default",
        systemPrompt,
        messages: [...messages],
        tools: toolDefs,
        temperature: agent.temperature ?? 0.7,
    };
    const hookResult = await hooks.dispatch(HookEvent.PreLLMCall, { request }, sessionId);
    if (hookResult.action === "block") {
        throw new LLMBlockedError(hookResult.reason);
    }
    if (hookResult.action === "modify") {
        request = hookResult.data.request;
    }
    const stream = await llm.stream(request);
    let text = "";
    const toolCalls = [];
    for await (const event of stream) {
        if (abort?.aborted)
            break;
        switch (event.type) {
            case "text-delta":
                text += event.text;
                emit({ type: "text:delta", text: event.text });
                break;
            case "reasoning-delta":
                emit({ type: "reasoning:delta", text: event.text });
                break;
            case "tool-call":
                toolCalls.push({
                    id: event.id,
                    name: event.name,
                    args: event.args,
                });
                break;
        }
    }
    const usage = await stream.usage;
    const finishReason = await stream.finishReason;
    await hooks.dispatch(HookEvent.PostLLMCall, { text, usage, finishReason }, sessionId);
    return { text, toolCalls, usage, finishReason };
}
//# sourceMappingURL=think.js.map