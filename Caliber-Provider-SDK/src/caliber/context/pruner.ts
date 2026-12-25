// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Message } from "../llm/types.js"
import type { Pruner, PruneConfig, TokenEstimator } from "./types.js"
import { CharBasedEstimator } from "./estimator.js"

const DEFAULT_PRUNE_PRESERVE_LAST_N = 4

export class DefaultPruner implements Pruner {
  private readonly estimator: TokenEstimator

  constructor(estimator?: TokenEstimator) {
    this.estimator = estimator ?? new CharBasedEstimator()
  }

  get tokenEstimator(): TokenEstimator {
    return this.estimator
  }

  shouldPrune(messages: readonly Message[], maxTokens: number): boolean {
    return this.estimator.estimate(messages) > maxTokens
  }

  prune(messages: readonly Message[], config: PruneConfig): Message[] {
    const preserveN = config.preserveLastN ?? DEFAULT_PRUNE_PRESERVE_LAST_N
    const splitAt = Math.max(0, messages.length - preserveN)
    const tail = messages.slice(splitAt)
    const head = messages.slice(0, splitAt)

    const system: Message[] = []
    const droppable: Message[] = []

    for (const msg of head) {
      if (config.preserveSystemPrompt && msg.role === "system") {
        system.push(msg)
      } else {
        droppable.push(msg)
      }
    }

    let dropCount = 0
    while (dropCount < droppable.length) {
      const kept = [...system, ...droppable.slice(dropCount), ...tail]
      if (this.estimator.estimate(kept) <= config.maxTokens) break
      dropCount++
    }

    return [...system, ...droppable.slice(dropCount), ...tail]
  }
}
