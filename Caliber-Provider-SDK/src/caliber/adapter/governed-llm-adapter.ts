// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { RETRYABLE_STATUS } from "./caliber-adapter.ts"
import type { LossSignal, Tin } from "../types.ts"

/**
 * The governed LLM seam for the awesome-agent-sdk merge.
 *
 * The awesome loop thinks above an `LLMAdapter`; this decorator paces each
 * send through the governor, observes the headers-time, reports loss by
 * status and settles with the provider bill, without rewriting one
 * content byte. Structural throughout: no `@awesome-agent/*` import, so
 * the seam stays usable without the SDK (the caliber-adapter.ts precedent).
 * The real `LLMAdapter` satisfies these shapes at the composition entry.
 *
 * Ordering (RRD-5): retry lives OUTSIDE. Every attempt passes through
 * this seam, so each attempt paces and reports; this unit never retries.
 * Backoff ownership (RRD-6): the governor pace prices congestion spacing,
 * the outer retry prices failure backoff; both apply.
 *
 * Accounting (proved in `proofs/CaliberGovernedAdapter.lean`): each
 * attempt paces its estimate; a failed attempt forgives it (`Governor.forgive`
 * reverses the pace charge, clamped, never the bucket deficit); the surviving
 * attempt settles against the bill. An unforgiven turn charges
 * `max(sum(estimates), bill)` (`turnCharge_eq_max`, witnessed by
 * `retry_excess_witness` at 800 vs 604); a forgiven one ends exactly at the
 * bill (`forgive_turn`, pinned at 604 for 400+604).
 *
 * @module
 */

export interface GovernedUsage {
  readonly inputTokens: number
  readonly outputTokens: number
}

/** A governed stream: async parts plus the usage and finish reason as promises. */
export interface GovernedStream {
  [Symbol.asyncIterator](): AsyncIterator<unknown>
  readonly usage: Promise<GovernedUsage>
  readonly finishReason: Promise<unknown>
}

/** The inner adapter the governed seam wraps: it streams; the seam governs. */
export interface GovernedInner {
  stream(request: unknown): Promise<GovernedStream>
}

/** The governor surface this seam touches. Effect-free and structural. */
export interface GovernedCaliber {
  paceDelayMs(scope: string, tin: Tin, costTokens?: number, flow?: string): Promise<number>
  observe(scope: string, rttMs: number): Promise<void>
  onLoss(scope: string, kind: LossSignal): Promise<void>
  settle(scope: string, flow: string, billedTokens: number): Promise<void>
  forgive(scope: string, flow: string, costTokens: number): Promise<void>
}

/** Options for the governed adapter: which governor, scope and flow to charge. */
export interface GovernedLLMOptions {
  readonly caliber: GovernedCaliber
  readonly scope: string
  readonly flow: string
  readonly tin?: Tin
  /** Request size estimate when the caller knows better than the seam. */
  readonly estimateCost?: number
}

const statusOf = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) return undefined
  if ("status" in error && typeof error.status === "number") return error.status
  if ("statusCode" in error && typeof error.statusCode === "number") return error.statusCode
  return undefined
}

// Mirrors caliber-adapter.ts `lossKind`: 429 is a rate limit, the retryable
// set is overload, anything else (notably 500) is not congestion.
const lossKind = (status: number): LossSignal | null =>
  status === 429 ? "rate-limit" : RETRYABLE_STATUS.has(status) ? "overload" : null

const estimateOf = (request: unknown, override?: number): number => {
  if (override !== undefined) return Math.max(0, override)
  if (typeof request !== "object" || request === null || !("messages" in request)) return 0
  try {
    return Math.ceil(JSON.stringify(request.messages ?? []).length / 4)
  } catch {
    return 0
  }
}

const billedOf = (usage: unknown): number | undefined => {
  if (typeof usage !== "object" || usage === null) return undefined
  if (!("inputTokens" in usage) || !("outputTokens" in usage)) return undefined
  const { inputTokens, outputTokens } = usage
  if (typeof inputTokens === "number" && typeof outputTokens === "number") {
    return inputTokens + outputTokens
  }
  return undefined
}

const isFinishWithUsage = (event: unknown): event is { usage: unknown } =>
  typeof event === "object" &&
  event !== null &&
  "type" in event &&
  event.type === "finish" &&
  "usage" in event

const sleep = (ms: number): Promise<void> =>
  ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms))

/** The governed LLM adapter: pace, stream, observe, settle on the bill, forgive failures. */
export class GovernedLLMAdapter {
  private readonly inner: GovernedInner
  private readonly options: GovernedLLMOptions

  constructor(inner: GovernedInner, options: GovernedLLMOptions) {
    this.inner = inner
    this.options = options
  }

  async stream(request: unknown): Promise<GovernedStream> {
    const { caliber, scope, flow, tin = "bulk", estimateCost } = this.options
    const cost = estimateOf(request, estimateCost)
    const delay = await caliber.paceDelayMs(scope, tin, cost, flow)
    await sleep(delay)
    const startedAt = Date.now()
    let inner: GovernedStream
    try {
      inner = await this.inner.stream(request)
    } catch (error) {
      // The send never got headers: forgive its estimate, report what
      // the status says, settle nothing, and let the OUTER retry decide.
      await caliber.forgive(scope, flow, cost)
      const status = statusOf(error)
      const kind = status === undefined ? "overload" : lossKind(status)
      if (kind !== null) await caliber.onLoss(scope, kind)
      throw error
    }
    // Headers-time, not think-time (RRD-7): the link signal prices the
    // round trip, never the model's reasoning.
    await caliber.observe(scope, Date.now() - startedAt)
    // A bare AsyncIterator is not itself iterable: drive it by hand so the
    // tap sees every event of the single allowed pass (RRD-9). The wrapper
    // is single-use like DefaultLLMStream: a second iteration throws
    // instead of silently yielding nothing.
    const source = inner[Symbol.asyncIterator]()
    let consumed = false
    const tapped = (async function* (): AsyncGenerator<unknown> {
      try {
        for (;;) {
          const next = await source.next()
          if (next.done) return
          if (isFinishWithUsage(next.value)) {
            const billed = billedOf(next.value.usage)
            if (billed !== undefined) await caliber.settle(scope, flow, billed)
          }
          yield next.value
        }
      } catch (error) {
        // Cut mid-stream: no bill arrived, so forgive the estimate and
        // settle nothing; the cut is congestion until a status says
        // otherwise.
        await caliber.forgive(scope, flow, cost)
        const status = statusOf(error)
        const kind = status === undefined ? "overload" : lossKind(status)
        if (kind !== null) await caliber.onLoss(scope, kind)
        throw error
      }
    })()
    return {
      [Symbol.asyncIterator]: () => {
        if (consumed) throw new Error("GovernedLLMStream can only be iterated once")
        consumed = true
        return tapped
      },
      usage: inner.usage,
      finishReason: inner.finishReason,
    }
  }
}
