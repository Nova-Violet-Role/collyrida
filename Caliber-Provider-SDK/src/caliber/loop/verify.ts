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
