import { HookEvent } from "../hook/types.js";
export async function verifyPhase(config, output, finishReason, sessionId) {
    const hookResult = await config.hooks.dispatch(HookEvent.Stop, { output, finishReason }, sessionId);
    return hookResult.action === "block";
}
//# sourceMappingURL=verify.js.map