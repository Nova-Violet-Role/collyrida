import type { LLMAdapter, LLMRequest, LLMStream } from "./types.js";
export interface RetryConfig {
    readonly maxRetries?: number;
    readonly baseDelay?: number;
    readonly maxDelay?: number;
    readonly retryableStatuses?: readonly number[];
    readonly isRetryable?: (error: Error) => boolean;
    readonly onRetry?: (attempt: number, error: Error, delay: number) => void;
}
/**
 * The retry set both retrying layers share: the loop's set (proved as the
 * predicate shape in `CaliberGovernedAdapter.isRetryableNew_iff`), which is
 * the adapter default plus the two transport failures 504/529. One constant,
 * two callers (the loop, the fetch seam) — a set that lives in two files
 * drifts into two sets.
 */
export declare const RETRYABLE_STATUSES: readonly number[];
/**
 * The proved backoff, shared: `rawDelay` doubled per attempt
 * (`CaliberRetry.rawDelay_step`), jittered against herds, capped
 * (`CaliberRetry.capDelay_bound`). `random` is injectable so tests pin the
 * number instead of the distribution.
 */
export declare function retryDelayMs(base: number, attempt: number, cap: number, random?: () => number): number;
export declare class RetryLLMAdapter implements LLMAdapter {
    private readonly inner;
    private readonly maxRetries;
    private readonly baseDelay;
    private readonly maxDelay;
    private readonly retryableStatuses;
    private readonly isRetryable?;
    private readonly onRetry?;
    constructor(inner: LLMAdapter, config?: RetryConfig);
    stream(request: LLMRequest): Promise<LLMStream>;
    private shouldRetry;
    private calculateDelay;
    protected sleep(ms: number): Promise<void>;
}
//# sourceMappingURL=retry-adapter.d.ts.map