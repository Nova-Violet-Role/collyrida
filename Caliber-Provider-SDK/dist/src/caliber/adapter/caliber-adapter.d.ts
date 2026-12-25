/**
 * Caliber adapter seam, provider-agnostic.
 *
 * This file knows nothing about any particular AI SDK. It wraps a `fetch` and,
 * optionally, a model object, using only structural types. That is what keeps
 * the package usable without an AI SDK at all, and what makes it a complete
 * adapter rather than an adapter-for-adapters: a binding file (openai.ts,
 * openai-compatible.ts, or your own) supplies the provider specifics.
 *
 * Three things a governed request does:
 *
 *   1. PACES before the send, the governor returns a delay in ms, computed
 *      from the flow's token bucket and the CoDel latency signal.
 *   2. OBSERVES the round trip, the measured RTT feeds both the CoDel window
 *      and the YeAH congestion window.
 *   3. REPORTS LOSS, 429 is a rate limit, 503/504/529 are overload; each feeds
 *      the YeAH penalty.
 *
 * The tin and flow travel as request headers so the fetch wrapper can read them
 * at send time. They are deleted before the request leaves, because the provider
 * has no use for them. A binding that forgets to set them is not broken, it
 * simply paces every request as `bulk`, which is the safe direction.
 *
 * @module
 */
import { Caliber } from "../service.ts";
import type { Tin } from "../types.ts";
/** Statuses the governor treats as a loss signal. */
export declare const RETRYABLE_STATUS: ReadonlySet<number>;
/** Request header carrying the traffic class. */
export declare const TIN_HEADER = "x-caliber-tin";
/** Request header carrying the flow identity (usually a session or tenant id). */
export declare const FLOW_HEADER = "x-caliber-flow";
/** The scope a model-level call is accounted against. */
export declare const MODEL_SCOPE = "caliber://model";
/**
 * A per-flow departure queue.
 *
 * The governor computes a delay. That is a policy, not spacing. Without a queue,
 * every concurrent caller computes its delay from the same bucket state, sleeps
 * in parallel, and they all leave together: a probe measured ten requests given
 * a 10s delay each departing at ONE instant. Concurrency divided the elapsed
 * time by ten, which is to say it multiplied the rate by ten.
 *
 * The queue makes the delay a reservation. A caller claims the next departure
 * slot before it sleeps, so the next caller's slot starts after it. Proved in
 * proofs/QueueStride.lean: `fold_slot_ge` (queued sends spend at least the
 * sum of their delays) and `slot_strict` (with a positive delay every
 * send departs strictly after the one before).
 *
 * Flows are independent: two tenants do not serialise against each other, only
 * against themselves, which is the same unit the fair share splits on.
 */
export declare class FlowQueue {
    private readonly now;
    private readonly sleep;
    private readonly next;
    constructor(now?: () => number, sleep?: (ms: number) => Promise<void>);
    /** The instant the next send on this flow may depart, without claiming it. */
    peek(flow: string): number;
    /**
     * Claim a departure slot and wait for it.
     *
     * `delay` is the governor's pace for this request. The wait is the later of
     * "the previous send on this flow has departed" and "this request's own
     * delay", so a queue never double-charges and never leaves a gap the governor
     * did not ask for.
     */
    enqueue<T>(flow: string, delay: number, send: () => Promise<T>): Promise<T>;
    /** Forget flows that have gone quiet, so the map cannot grow without bound. */
    prune(idleMs?: number): void;
}
/**
 * What one stream looked like from the seam.
 *
 * Every number here is only observable where the bytes pass, which is why the
 * tap lives in this file and not in a test. The distinction that matters is
 * `ttftMs` against `firstContentMs`: a reasoning model thinks before it answers,
 * so the gap between the two is the visible thinking duration, and a total wall
 * clock cannot show it.
 */
export interface StreamSample {
    /** First byte of the body. */
    readonly ttfbMs: number;
    /** First delta of any kind, reasoning or content. */
    readonly ttftMs: number;
    /** First delta that carried answer text, or `null` if none arrived. */
    readonly firstContentMs: number | null;
    /** Time spent thinking before any answer text: `firstContentMs - ttftMs`. */
    readonly thinkMs: number | null;
    readonly chunks: number;
    readonly reasoningChunks: number;
    readonly contentChunks: number;
    /** Gaps between consecutive chunks, in arrival order. */
    readonly interChunkMs: readonly number[];
    /** Whether the stream ended with the provider's own terminator. */
    readonly done: boolean;
    readonly totalMs: number;
    /** Bytes seen on the body. */
    readonly bytes: number;
    /**
     * Absolute instants, in epoch milliseconds.
     *
     * The relative fields above are measured from one origin, which differs
     * between the caller and the tap, the tap starts when the fetch is made,
     * the caller starts when it asks. Absolute stamps are origin-independent, so
     * any two clocks can be compared by subtraction: how long the SDK took to turn
     * the first delta into the first part the application saw, for instance.
     */
    readonly ttfbAt?: number;
    readonly ttftAt?: number;
    readonly firstContentAt?: number;
    readonly totalAt?: number;
    /**
     * What the provider actually sent, when the tap was asked to keep it.
     *
     * Counting chunks proves a stream arrived; keeping the text proves the same
     * content arrived. The second is the property an adapter is judged on, and it
     * is the only way to catch a stream that is delivered but degraded.
     */
    readonly text?: string;
    readonly reasoning?: string;
    /** The kinds in arrival order: `"r"` for reasoning, `"c"` for content. */
    readonly order?: readonly string[];
    /**
     * The provider''s own usage block, if it sent one.
     *
     * Read from the wire rather than from the SDK, because whether a usage block
     * arrives at all is an SDK choice (`stream_options`), and the billed token
     * count must not depend on which SDK is in front of it.
     */
    readonly usage?: unknown;
}
/**
 * Watch an SSE body and report what happened, without changing a byte.
 *
 * A non-SSE response is returned untouched and never sampled: the tap exists for
 * streams, and buffering a JSON body to measure it would be a cost with no
 * measurement to show for it.
 *
 * `collect` keeps the text and the reasoning, so what the provider sent can be
 * compared against what the application received. It is off by default and costs
 * nothing when off.
 */
export declare function observeStream(response: Response, onSample: (sample: StreamSample) => void, options?: {
    startedAt?: number;
    collect?: boolean;
}): Response;
/**
 * Wrap a `fetch` so every request through it is governed.
 *
 * Pass the result as the provider's `fetch` option:
 *
 *   const provider = create[OI]({ apiKey, fetch: caliberFetch(fetch, caliber) })
 *
 * When the governor is switched off the wrapper still exists but returns the
 * delay `0` and does no accounting, the switch is read per request, so flipping
 * it takes effect on the next call rather than at construction.
 *
 * `onStream` turns on the measurement tap. It is opt-in and costs nothing when
 * absent: without it the body is handed back exactly as it arrived.
 *
 * `chargeTokens` says whether this seam owns the turn's tokens. It does when it
 * is the only seam attached. It does not when `governedModel` wraps the same
 * turn: this seam sees the endpoint but never the provider's bill, while the
 * model seam sees the bill and never the endpoint, so the two are different
 * axes, this one owns latency, that one owns spend. Charging here as well
 * would put one turn's tokens in two scopes, and the cluster root bounds their
 * sum.
 */
export declare function caliberFetch(fetchImpl: typeof fetch, caliber: Caliber.Interface, queue?: FlowQueue, options?: {
    onStream?: (sample: StreamSample) => void;
    collect?: boolean;
    chargeTokens?: boolean;
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
}): typeof fetch;
/**
 * The subset of a model this seam touches. Structural on purpose: no AI SDK
 * type is imported, so any object with these two methods qualifies.
 */
export interface GovernableModel {
    doGenerate: (options: any) => PromiseLike<any>;
    doStream: (options: any) => PromiseLike<any>;
}
/**
 * Wrap a model so its calls are governed, for SDKs that replace the `fetch`
 * they were given and therefore never reach `caliberFetch`.
 *
 * At this level the request headers are not visible, so the tin comes from the
 * binding's default rather than from the caller. Pass `"bulk"` when unsure: a
 * bulk call may be delayed, an interactive one may not.
 */
export declare function governedModel<M extends GovernableModel>(model: M, caliber: Caliber.Interface, options?: {
    tin?: Tin;
    flow?: string;
    queue?: FlowQueue;
}): M;
/**
 * A model wrapper bound to one governor.
 *
 * For call sites that wrap models where they are built, not where they are
 * called, a provider loader that selects its own model objects has no place to
 * thread the service through each call. The tin and flow are fixed here for the
 * same reason they are fixed in `governedModel`: at this level the request
 * headers are gone, so the binding's default is the only honest answer.
 */
export declare const governedModelFor: (caliber: Caliber.Interface, options?: {
    tin?: Tin;
    flow?: string;
    queue?: FlowQueue;
}) => <M extends GovernableModel>(model: M) => M;
/**
 * Options a binding passes to the seam.
 *
 * `tin` and `flow` are DEFAULTS the binding writes onto outgoing headers when
 * the caller has not set them. This is the whole difference between
 * adapter-for-adapters and a complete adapter: without these, every request
 * paces as `bulk` and the interactive exemption never fires.
 */
export interface CaliberOptions {
    /** Default traffic class for this provider. Default `"interactive"`. */
    readonly tin?: Tin;
    /** Default flow identity. Default `"default"`. */
    readonly flow?: string;
    /** Per-request override hook; return `undefined` to use the defaults. */
    readonly classify?: (init: RequestInit | undefined) => {
        tin?: Tin;
        flow?: string;
    } | undefined;
}
/**
 * Wrap a provider factory so the provider it returns is governed, with the tin
 * and flow headers already defaulted.
 *
 * A binding is then three lines:
 *
 *   export const caliberOpenAI = (settings, options) =>
 *     withCaliber(createOpenAI, settings, options, caliber)
 *
 * The wrapper adds a `fetch` only when the caller did not supply one, and
 * composes when they did, so a caller's own instrumentation still runs, with
 * the governor underneath it.
 */
export declare function withCaliber<S extends {
    fetch?: typeof fetch;
}, P>(factory: (settings: S) => P, settings: S | undefined, options: CaliberOptions | undefined, caliber: Caliber.Interface): P;
//# sourceMappingURL=caliber-adapter.d.ts.map