// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { LLMAdapter, LLMRequest, LLMStream } from "./types.js"
import { LLMRequestError } from "../errors.js"

export interface RetryConfig {
  readonly maxRetries?: number
  readonly baseDelay?: number
  readonly maxDelay?: number
  readonly retryableStatuses?: readonly number[]
  readonly isRetryable?: (error: Error) => boolean
  readonly onRetry?: (attempt: number, error: Error, delay: number) => void
}

const DEFAULT_MAX_RETRIES = 3
const DEFAULT_BASE_DELAY = 1000
const DEFAULT_MAX_DELAY = 30_000
const DEFAULT_RETRYABLE_STATUSES: readonly number[] = [429, 500, 503]
const STATUS_CODE_PATTERN = /\((\d+)\)/

/**
 * The retry set both retrying layers share: the loop's set (proved as the
 * predicate shape in `CaliberGovernedAdapter.isRetryableNew_iff`), which is
 * the adapter default plus the two transport failures 504/529. One constant,
 * two callers (the loop, the fetch seam) — a set that lives in two files
 * drifts into two sets.
 */
export const RETRYABLE_STATUSES: readonly number[] = [429, 500, 503, 504, 529]

/**
 * The proved backoff, shared: `rawDelay` doubled per attempt
 * (`CaliberRetry.rawDelay_step`), jittered against herds, capped
 * (`CaliberRetry.capDelay_bound`). `random` is injectable so tests pin the
 * number instead of the distribution.
 */
export function retryDelayMs(base: number, attempt: number, cap: number, random: () => number = Math.random): number {
  const jitter = 0.85 + random() * 0.3
  return Math.min(base * Math.pow(2, attempt) * jitter, cap)
}

export class RetryLLMAdapter implements LLMAdapter {
  private readonly inner: LLMAdapter
  private readonly maxRetries: number
  private readonly baseDelay: number
  private readonly maxDelay: number
  private readonly retryableStatuses: readonly number[]
  private readonly isRetryable?: (error: Error) => boolean
  private readonly onRetry?: (attempt: number, error: Error, delay: number) => void

  constructor(inner: LLMAdapter, config?: RetryConfig) {
    this.inner = inner
    this.maxRetries = config?.maxRetries ?? DEFAULT_MAX_RETRIES
    this.baseDelay = config?.baseDelay ?? DEFAULT_BASE_DELAY
    this.maxDelay = config?.maxDelay ?? DEFAULT_MAX_DELAY
    this.retryableStatuses = config?.retryableStatuses ?? DEFAULT_RETRYABLE_STATUSES
    this.isRetryable = config?.isRetryable
    this.onRetry = config?.onRetry
  }

  async stream(request: LLMRequest): Promise<LLMStream> {
    let lastError!: Error

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.inner.stream(request)
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err))

        if (attempt === this.maxRetries || !this.shouldRetry(lastError)) {
          throw lastError
        }

        const calculated = this.calculateDelay(attempt)
        const hinted =
          lastError instanceof LLMRequestError
            ? lastError.retryAfterMs
            : undefined
        const delay =
          hinted !== undefined ? Math.max(calculated, hinted) : calculated
        this.onRetry?.(attempt + 1, lastError, delay)
        await this.sleep(delay)
      }
    }

    throw lastError
  }

  private shouldRetry(error: Error): boolean {
    if (this.isRetryable) {
      return this.isRetryable(error)
    }

    const match = error.message.match(STATUS_CODE_PATTERN)
    if (!match) return false
    return this.retryableStatuses.includes(parseInt(match[1]))
  }

  private calculateDelay(attempt: number): number {
    return retryDelayMs(this.baseDelay, attempt, this.maxDelay)
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}
