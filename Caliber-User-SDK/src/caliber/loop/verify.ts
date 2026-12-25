import type { FinishReason } from "../llm/types.ts"
import { HookEvent } from "../hook/types.ts"
import type { LoopConfig } from "./types.ts"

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
