// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { serializeToolContent } from "../tool/types.js";
import { HookEvent } from "../hook/types.js";
export async function executePhase(config, emit, assistantText, toolCalls, messages, toolCallLogs, sessionId, abort) {
    const { hooks, executor, agent } = config;
    const contentParts = [
        ...(assistantText
            ? [{ type: "text", text: assistantText }]
            : []),
        ...toolCalls.map((tc) => ({
            type: "tool_call",
            id: tc.id,
            name: tc.name,
            args: tc.args,
        })),
    ];
    messages.push({ role: "assistant", content: contentParts });
    const resolvedCalls = [];
    let blockedReason = null;
    for (const tc of toolCalls) {
        emit({
            type: "tool:start",
            callId: tc.id,
            name: tc.name,
            args: tc.args,
        });
        if (blockedReason !== null) {
            continue;
        }
        const hookResult = await hooks.dispatch(HookEvent.PreToolUse, { toolCall: tc }, sessionId);
        if (hookResult.action === "block") {
            blockedReason = hookResult.reason;
            continue;
        }
        if (hookResult.action === "modify") {
            resolvedCalls.push({ ...tc, args: hookResult.data.args });
        }
        else {
            resolvedCalls.push(tc);
        }
    }
    if (blockedReason !== null) {
        for (const tc of toolCalls) {
            messages.push({
                role: "tool",
                toolCallId: tc.id,
                content: `Blocked: ${blockedReason}`,
                isError: true,
            });
            toolCallLogs.push({
                name: tc.name,
                args: tc.args,
                error: `Blocked: ${blockedReason}`,
            });
        }
        return { blocked: true };
    }
    const toolContext = {
        sessionId,
        agentId: agent.id,
        abort,
        extensions: config.toolExtensions ?? {},
    };
    const execResult = await executor.execute(resolvedCalls, toolContext, (callId, data) => {
        emit({
            type: "tool:progress",
            callId,
            progress: data.progress,
            total: data.total,
            message: data.message,
        });
    });
    for (const tc of resolvedCalls) {
        const result = execResult.results.get(tc.id);
        if (!result)
            continue;
        const serializedForLLM = serializeToolContent(result.content);
        messages.push({
            role: "tool",
            toolCallId: tc.id,
            content: serializedForLLM,
            isError: !result.success,
        });
        emit({
            type: "tool:end",
            callId: tc.id,
            result: { success: result.success, content: result.content },
        });
        toolCallLogs.push({
            name: tc.name,
            args: tc.args,
            ...(result.success
                ? { result: serializedForLLM }
                : { error: serializedForLLM }),
        });
        await hooks.dispatch(HookEvent.PostToolUse, { toolCall: tc, result }, sessionId);
    }
    return { blocked: execResult.blocked };
}
//# sourceMappingURL=execute.js.map