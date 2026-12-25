// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { FinishReason } from "../llm/types.js"
import { HookEvent } from "../hook/types.js"
import type { LoopConfig } from "./types.js"

export async function verifyPhase(
  config: LoopConfig,
  output: string,
  finishReason: FinishReason,
  sessionId: string,
): Promise<boolean> {
  const hookResult = await config.hooks.dispatch(
    HookEvent.Stop,
    { output, finishReason },
    sessionId,
  )

  return hookResult.action === "block"
}
