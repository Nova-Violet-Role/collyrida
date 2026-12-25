// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { LoopPhase } from "./types.js";
export function createInitialState(maxIterations) {
    return {
        phase: LoopPhase.Idle,
        iteration: 0,
        maxIterations,
        tokenUsage: { input: 0, output: 0 },
        toolCallCount: 0,
        blocked: false,
    };
}
export function transition(state, action) {
    switch (action.type) {
        case "next_phase":
            return { ...state, phase: action.phase };
        case "increment_iteration":
            return { ...state, iteration: state.iteration + 1 };
        case "add_tokens":
            return {
                ...state,
                tokenUsage: {
                    input: state.tokenUsage.input + action.usage.input,
                    output: state.tokenUsage.output + action.usage.output,
                },
            };
        case "add_tool_calls":
            return { ...state, toolCallCount: state.toolCallCount + action.count };
        case "set_blocked":
            return { ...state, blocked: true, error: action.reason };
        case "set_error":
            return { ...state, phase: LoopPhase.Error, error: action.error };
        case "reset_blocked":
            return { ...state, blocked: false, error: undefined };
        default: {
            const exhausted = action;
            throw new Error(`Unknown state action: ${exhausted.type}`);
        }
    }
}
//# sourceMappingURL=state.js.map