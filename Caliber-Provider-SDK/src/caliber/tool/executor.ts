// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { ToolCall, ToolResult, ToolContext, ToolProgressData } from "./types.ts"
import type {
  ToolRegistry,
  ToolExecutor,
  ToolExecutionResult,
  ToolError,
  OnToolProgress,
} from "./executor-types.ts"
import type { ToolMiddlewarePipeline } from "./middleware-types.ts"
import { ToolExecutionError } from "../errors.ts"

export class DefaultToolExecutor implements ToolExecutor {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly pipeline?: ToolMiddlewarePipeline
  ) {}

  async execute(
    calls: readonly ToolCall[],
    context: ToolContext,
    onProgress?: OnToolProgress
  ): Promise<ToolExecutionResult> {
    const results = new Map<string, ToolResult>()
    const errors: ToolError[] = []
    let blocked = false

    interface Slot {
      readonly result: ToolResult
      readonly error?: ToolError
      readonly wasBlocked?: boolean
    }
    const slots: Slot[] = new Array(calls.length)

    await Promise.all(
      calls.map(async (call, index) => {
        const tool = this.registry.get(call.name)

        if (!tool) {
          const error: ToolError = {
            callId: call.id,
            toolName: call.name,
            error: `Tool "${call.name}" not found`,
          }
          slots[index] = {
            result: { success: false, content: error.error },
            error,
          }
          return
        }

        try {
          let args = call.args

          if (this.pipeline) {
            const beforeResult = await this.pipeline.runBefore({
              toolCall: call,
              tool,
              toolContext: context,
            })

            if (beforeResult.action === "block") {
              slots[index] = {
                result: {
                  success: false,
                  content: `Blocked: ${beforeResult.reason}`,
                },
                wasBlocked: true,
              }
              return
            }

            if (beforeResult.action === "modify") {
              args = beforeResult.args
            }
          }

          const callContext: ToolContext = onProgress
            ? { ...context, emitProgress: (data: ToolProgressData) => onProgress(call.id, data) }
            : context
          let result = await tool.execute(args, callContext)

          if (this.pipeline) {
            result = await this.pipeline.runAfter(
              { toolCall: call, tool, toolContext: context },
              result
            )
          }

          slots[index] = { result }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          const wrapped = new ToolExecutionError(call.name, msg).message
          slots[index] = {
            result: { success: false, content: msg },
            error: { callId: call.id, toolName: call.name, error: wrapped },
          }
        }
      })
    )

    calls.forEach((call, index) => {
      const slot = slots[index]
      if (!slot) return
      results.set(call.id, slot.result)
      if (slot.error) errors.push(slot.error)
      if (slot.wasBlocked) blocked = true
    })

    return { results, blocked, errors }
  }
}
