// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type {
  Message,
  LLMRequest,
  LLMToolDefinition,
  Usage,
  FinishReason,
} from "../llm/types.js"
import type { ToolCall } from "../tool/types.js"
import { HookEvent } from "../hook/types.js"
import { LLMBlockedError } from "../errors.js"
import type { LoopConfig, LoopEvent, LoopState } from "./types.js"

export interface ThinkResult {
  readonly text: string
  readonly toolCalls: ToolCall[]
  readonly usage: Usage
  readonly finishReason: FinishReason
}

export async function thinkPhase(
  config: LoopConfig,
  emit: (event: LoopEvent) => void,
  systemPrompt: string,
  messages: readonly Message[],
  state: LoopState,
  sessionId: string,
  forceNoTools = false,
  abort?: AbortSignal,
): Promise<ThinkResult> {
  const { llm, agent, hooks, tools } = config

  const maxSteps = agent.maxSteps ?? state.maxIterations
  const toolDefs: LLMToolDefinition[] =
    !forceNoTools && state.iteration <= maxSteps
      ? tools.getAll().map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        }))
      : []

  let request: LLMRequest = {
    model: agent.model ?? "default",
    systemPrompt,
    messages: [...messages],
    tools: toolDefs,
    temperature: agent.temperature ?? 0.7,
  }

  const hookResult = await hooks.dispatch(
    HookEvent.PreLLMCall,
    { request },
    sessionId,
  )
  if (hookResult.action === "block") {
    throw new LLMBlockedError(hookResult.reason)
  }
  if (hookResult.action === "modify") {
    request = hookResult.data.request
  }

  const stream = await llm.stream(request)

  let text = ""
  const toolCalls: ToolCall[] = []

  for await (const event of stream) {
    if (abort?.aborted) break
    switch (event.type) {
      case "text-delta":
        text += event.text
        emit({ type: "text:delta", text: event.text })
        break
      case "reasoning-delta":
        emit({ type: "reasoning:delta", text: event.text })
        break
      case "tool-call":
        toolCalls.push({
          id: event.id,
          name: event.name,
          args: event.args,
        })
        break
    }
  }

  const usage = await stream.usage
  const finishReason = await stream.finishReason

  await hooks.dispatch(
    HookEvent.PostLLMCall,
    { text, usage, finishReason },
    sessionId,
  )

  return { text, toolCalls, usage, finishReason }
}
