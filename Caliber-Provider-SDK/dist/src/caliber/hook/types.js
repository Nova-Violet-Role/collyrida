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