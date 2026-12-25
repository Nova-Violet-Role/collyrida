// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { SubagentConfig, SubagentResult, SubagentRunner } from "./types.ts"
import type { LoopResult, RunnableLoop } from "../loop/types.ts"

export type LoopFactory = (config: SubagentConfig) => RunnableLoop

export class DefaultSubagentRunner implements SubagentRunner {
  constructor(private readonly createLoop: LoopFactory) {}

  async spawn(config: SubagentConfig): Promise<SubagentResult> {
    const controller = new AbortController()

    let onParentAbort: (() => void) | undefined
    if (config.abort) {
      if (config.abort.aborted) {
        controller.abort()
      } else {
        onParentAbort = () => controller.abort()
        config.abort.addEventListener("abort", onParentAbort, { once: true })
      }
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined
    if (config.timeout) {
      timeoutId = setTimeout(() => controller.abort(), config.timeout)
    }

    try {
      const loop = this.createLoop(config)
      const sessionId = `sub:${config.parentSessionId}:${Date.now().toString(36)}`
      const result = await loop.run(config.task, sessionId, { abort: controller.signal })
      return this.toSubagentResult(result)
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      if (config.abort && onParentAbort) {
        config.abort.removeEventListener("abort", onParentAbort)
      }
    }
  }

  async spawnParallel(
    configs: readonly SubagentConfig[],
  ): Promise<SubagentResult[]> {
    return Promise.all(configs.map((c) => this.spawn(c)))
  }

  private toSubagentResult(result: LoopResult): SubagentResult {
    return {
      success: result.success,
      output: result.output,
      tokenUsage: result.totalTokens,
      iterations: result.iterations,
    }
  }
}
