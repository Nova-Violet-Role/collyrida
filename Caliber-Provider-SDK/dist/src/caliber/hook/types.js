// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export var HookEvent;
(function (HookEvent) {
    HookEvent["SessionStart"] = "session:start";
    HookEvent["SessionEnd"] = "session:end";
    HookEvent["PreLLMCall"] = "llm:before";
    HookEvent["PostLLMCall"] = "llm:after";
    HookEvent["PreToolUse"] = "tool:before";
    HookEvent["PostToolUse"] = "tool:after";
    HookEvent["PreCompact"] = "context:before-compact";
    HookEvent["PostCompact"] = "context:after-compact";
    HookEvent["Stop"] = "loop:stop";
    HookEvent["Error"] = "loop:error";
})(HookEvent || (HookEvent = {}));
//# sourceMappingURL=types.js.map