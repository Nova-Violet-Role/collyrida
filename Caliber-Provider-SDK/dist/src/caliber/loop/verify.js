// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { HookEvent } from "../hook/types.js";
export async function verifyPhase(config, output, finishReason, sessionId) {
    const hookResult = await config.hooks.dispatch(HookEvent.Stop, { output, finishReason }, sessionId);
    return hookResult.action === "block";
}
//# sourceMappingURL=verify.js.map