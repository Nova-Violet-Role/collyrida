// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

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
import { Caliber } from "../service.ts"
import type { LossSignal, Tin } from "../types.ts"
import { parseRetryAfterMs } from "../errors.ts"
import { RETRYABLE_STATUSES as RETRY_SET, retryDelayMs } from "../llm/retry-adapter.ts"
import { Effect } from "effect"

/** Statuses the governor treats as a loss signal. */
export const RETRYABLE_STATUS: ReadonlySet<number> = new Set([429, 503, 504, 529])

/** Request header carrying the traffic class. */
export const TIN_HEADER = "x-caliber-tin"
/** Request header carrying the flow identity (usually a session or tenant id). */
export const FLOW_HEADER = "x-caliber-flow"

/** The scope a model-level call is accounted against. */
export const MODEL_SCOPE = "caliber://model"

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
export class FlowQueue {
  private readonly next = new Map<string, number>()

  constructor(
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  /** The instant the next send on this flow may depart, without claiming it. */
  peek(flow: string): number {
    return this.next.get(flow) ?? 0
  }

  /**
   * Claim a departure slot and wait for it.
   *
   * `delay` is the governor's pace for this request. The wait is the later of
   * "the previous send on this flow has departed" and "this request's own
   * delay", so a queue never double-charges and never leaves a gap the governor
   * did not ask for.
   */
  async enqueue<T>(flow: string, delay: number, send: () => Promise<T>): Promise<T> {
    const key = flow || "default"
    const at = Math.max(this.now(), this.next.get(key) ?? 0) + Math.max(0, delay)
    this.next.set(key, at)
    const wait = at - this.now()
    if (wait > 0) await this.sleep(wait)
    return send()
  }

  /** Forget flows that have gone quiet, so the map cannot grow without bound. */
  prune(idleMs = 60_000): void {
    const cutoff = this.now() - idleMs
    for (const [key, at] of this.next) if (at < cutoff) this.next.delete(key)
  }
}

// Structural, not the DOM's `RequestInfo`: this file is compiled by hosts that
// do not load the DOM library, and a request is only ever read for its URL.
type FetchInput = string | URL | { url: string }

const scopeOf = (input: FetchInput): string => {
  try {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url)
    return `${url.origin}${url.pathname}`
  } catch {
    return String(input)
  }
}

const lossKind = (status: number): LossSignal | null =>
  status === 429 ? "rate-limit" : RETRYABLE_STATUS.has(status) ? "overload" : null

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
  readonly ttfbMs: number
  /** First delta of any kind, reasoning or content. */
  readonly ttftMs: number
  /** First delta that carried answer text, or `null` if none arrived. */
  readonly firstContentMs: number | null
  /** Time spent thinking before any answer text: `firstContentMs - ttftMs`. */
  readonly thinkMs: number | null
  readonly chunks: number
  readonly reasoningChunks: number
  readonly contentChunks: number
  /** Gaps between consecutive chunks, in arrival order. */
  readonly interChunkMs: readonly number[]
  /** Whether the stream ended with the provider's own terminator. */
  readonly done: boolean
  readonly totalMs: number
  /** Bytes seen on the body. */
  readonly bytes: number
  /**
   * Absolute instants, in epoch milliseconds.
   *
   * The relative fields above are measured from one origin, which differs
   * between the caller and the tap, the tap starts when the fetch is made,
   * the caller starts when it asks. Absolute stamps are origin-independent, so
   * any two clocks can be compared by subtraction: how long the SDK took to turn
   * the first delta into the first part the application saw, for instance.
   */
  readonly ttfbAt?: number
  readonly ttftAt?: number
  readonly firstContentAt?: number
  readonly totalAt?: number
  /**
   * What the provider actually sent, when the tap was asked to keep it.
   *
   * Counting chunks proves a stream arrived; keeping the text proves the same
   * content arrived. The second is the property an adapter is judged on, and it
   * is the only way to catch a stream that is delivered but degraded.
   */
  readonly text?: string
  readonly reasoning?: string
  /** The kinds in arrival order: `"r"` for reasoning, `"c"` for content. */
  readonly order?: readonly string[]
  /**
   * The provider''s own usage block, if it sent one.
   *
   * Read from the wire rather than from the SDK, because whether a usage block
   * arrives at all is an SDK choice (`stream_options`), and the billed token
   * count must not depend on which SDK is in front of it.
   */
  readonly usage?: unknown
}

const SSE_TERMINATOR = "data: [DONE]"

interface Delta {
  readonly kind: "reasoning" | "content"
  readonly text: string
}

const deltaOf = (event: string): Delta | null => {
  const line = event
    .split("\n")
    .find((candidate) => candidate.startsWith("data:"))
  if (!line) return null
  const payload = line.slice(5).trim()
  if (payload === "[DONE]") return null
  try {
    const delta = JSON.parse(payload)?.choices?.[0]?.delta
    if (!delta) return null
    if (typeof delta.reasoning_content === "string" && delta.reasoning_content.length > 0)
      return { kind: "reasoning", text: delta.reasoning_content }
    if (typeof delta.reasoning === "string" && delta.reasoning.length > 0)
      return { kind: "reasoning", text: delta.reasoning }
    if (typeof delta.content === "string" && delta.content.length > 0) return { kind: "content", text: delta.content }
    return null
  } catch {
    return null
  }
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
export function observeStream(
  response: Response,
  onSample: (sample: StreamSample) => void,
  options?: { startedAt?: number; collect?: boolean },
): Response {
  const type = response.headers.get("content-type") ?? ""
  if (!response.body || !type.includes("text/event-stream")) return response

  const started = options?.startedAt ?? Date.now()
  const collect = options?.collect ?? false
  let ttfbMs: number | null = null
  let ttftMs: number | null = null
  let firstContentMs: number | null = null
  let ttfbAt: number | null = null
  let ttftAt: number | null = null
  let firstContentAt: number | null = null
  let chunks = 0
  let reasoningChunks = 0
  let contentChunks = 0
  let bytes = 0
  let done = false
  let previous: number | null = null
  const interChunkMs: number[] = []
  let buffer = ""
  let text = ""
  let reasoning = ""
  let usage: unknown = null
  const order: string[] = []
  const decoder = new TextDecoder()

  const consume = (chunk: string) => {
    buffer += chunk
    const events = buffer.split("\n\n")
    buffer = events.pop() ?? ""
    for (const event of events) {
      if (event.includes(SSE_TERMINATOR)) done = true
      if (event.includes("\"usage\"")) {
        try {
          const line = event.split("\n").find((candidate) => candidate.startsWith("data:"))
          const payload = line ? line.slice(5).trim() : ""
          if (payload && payload !== "[DONE]") {
            const parsed = JSON.parse(payload)
            if (parsed.usage) usage = parsed.usage
          }
        } catch {}
      }
      const delta = deltaOf(event)
      if (!delta) continue
      if (delta.kind === "reasoning") {
        reasoningChunks += 1
        reasoning += delta.text
        order.push("r")
      } else {
        contentChunks += 1
        text += delta.text
        order.push("c")
        if (firstContentMs === null) {
          firstContentMs = Date.now() - started
          firstContentAt = Date.now()
        }
      }
    }
  }

  const tapped = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = response.body!.getReader()
      try {
        for (;;) {
          const part = await reader.read()
          if (part.done) break
          const now = Date.now() - started
          if (ttfbMs === null) {
            ttfbMs = now
            ttfbAt = Date.now()
          }
          if (previous !== null) interChunkMs.push(now - previous)
          previous = now
          chunks += 1
          bytes += part.value.byteLength
          consume(decoder.decode(part.value, { stream: true }))
          if (ttftMs === null && (reasoningChunks > 0 || contentChunks > 0)) {
            ttftMs = now
            ttftAt = Date.now()
          }
          controller.enqueue(part.value)
        }
        controller.close()
      } catch (error) {
        controller.error(error)
        throw error
      } finally {
        const finishedAt = Date.now() - started
        onSample({
          ttfbMs: ttfbMs ?? finishedAt,
          ttftMs: ttftMs ?? finishedAt,
          firstContentMs,
          thinkMs: firstContentMs !== null && ttftMs !== null ? firstContentMs - ttftMs : null,
          chunks,
          reasoningChunks,
          contentChunks,
          interChunkMs,
          done,
          totalMs: finishedAt,
          bytes,
          ...(ttfbAt !== null ? { ttfbAt } : {}),
          ...(ttftAt !== null ? { ttftAt } : {}),
          ...(firstContentAt !== null ? { firstContentAt } : {}),
          totalAt: finishedAt + started,
          ...(collect ? { text, reasoning, order } : {}),
          ...(usage !== null ? { usage } : {}),
        })
      }
    },
    cancel(reason) {
      return response.body!.cancel(reason)
    },
  })

  return new Response(tapped, {
    status: response.status,
    statusText: response.statusText,
    headers: new Headers(response.headers),
  })
}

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
export function caliberFetch(
  fetchImpl: typeof fetch,
  caliber: Caliber.Interface,
  queue: FlowQueue = new FlowQueue(),
  options?: {
    onStream?: (sample: StreamSample) => void
    collect?: boolean
    chargeTokens?: boolean
    maxRetries?: number
    baseDelayMs?: number
    maxDelayMs?: number
  },
): typeof fetch {
  // Send-level retry, on by default: a 429/500/503/504/529 is re-paced and
  // re-sent up to maxRetries times before the failure surfaces. The set and
  // the backoff are the proved ones (CaliberRetry via llm/retry-adapter).
  // Layering, stated so the next reader does not "fix" it: the LOOP retries
  // turns, the SEAM retries sends, worst case 3 turn attempts × 3 sends,
  // every send paced and backed off, never a hammer. A bare-factory consumer
  // (no loop) gets transport retry from this layer alone.
  const maxRetries = options?.maxRetries ?? 2
  const baseDelayMs = options?.baseDelayMs ?? 1000
  const maxDelayMs = options?.maxDelayMs ?? 30000
  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
  return (async (input, init) => {
    const scope = scopeOf(input)
    const headers = new Headers(init?.headers)
    const tin = (headers.get(TIN_HEADER) as Tin | null) ?? "bulk"
    const flow = headers.get(FLOW_HEADER) ?? "default"
    headers.delete(TIN_HEADER)
    headers.delete(FLOW_HEADER)
    const estimate = typeof init?.body === "string" ? Math.ceil(init.body.length / 4) : 0
    const cost = options?.chargeTokens === false ? 0 : estimate
    const requestedAt = Date.now()
    for (let attempt = 0; ; attempt++) {
      // Every attempt re-paces, mirroring the loop: the governor sees
      // continued demand rather than one stale estimate.
      const pace = await Effect.runPromise(caliber.paceDelayMs(scope, tin, cost, flow))
      // The delay is claimed, not merely slept: the queue makes it a departure
      // slot, so concurrent callers space out instead of leaving together.
      const response = await queue.enqueue(`${scope}\u0000${flow}`, pace, async () => {
        const start = Date.now()
        const res = await fetchImpl(input, { ...init, headers })
        const rtt = Date.now() - start
        await Effect.runPromise(caliber.observe(scope, rtt))
        const kind = lossKind(res.status)
        if (kind !== null) await Effect.runPromise(caliber.onLoss(scope, kind))
        return res
      })
      if (!RETRY_SET.includes(response.status) || attempt >= maxRetries) {
        return options?.onStream
          ? observeStream(response, options.onStream, { startedAt: requestedAt, collect: options.collect })
          : response
      }
      // Retryable and attempts left: drain the failure so the socket closes,
      // forgive the paced estimate (the send bought nothing), honor
      // Retry-After above the proved backoff, and go again.
      await response.arrayBuffer().catch(() => undefined)
      await Effect.runPromise(caliber.forgive(scope, flow, cost))
      const hinted = parseRetryAfterMs(response.headers.get("retry-after"))
      const calculated = retryDelayMs(baseDelayMs, attempt, maxDelayMs)
      await sleep(hinted !== undefined ? Math.max(calculated, hinted) : calculated)
    }
  }) as typeof fetch
}

/**
 * The subset of a model this seam touches. Structural on purpose: no AI SDK
 * type is imported, so any object with these two methods qualifies.
 */
export interface GovernableModel {
  doGenerate: (options: any) => PromiseLike<any>
  doStream: (options: any) => PromiseLike<any>
}

const statusOf = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) return undefined
  const status = (error as { statusCode?: unknown }).statusCode
  return typeof status === "number" ? status : undefined
}

const promptTokens = (options: { prompt?: unknown }): number => {
  try {
    return Math.ceil(JSON.stringify(options.prompt ?? []).length / 4)
  } catch {
    return 0
  }
}

/**
 * The provider's own token count for a turn.
 *
 * The AI SDK v5 counts `inputTokens.total` and `outputTokens.total`; the v4
 * SDK counts `promptTokens` and `completionTokens`; both carry the wire
 * block's own total under `raw`. The wire total is read first, then the two
 * halves, the same order the Lean model reads them in
 * (`Settlement.billedOf`).
 *
 * `undefined` means the provider reported nothing, and the request estimate
 * stands: that is the documented fallback, and it is why the binding asks
 * the provider for the count.
 */
const billedTokensOf = (usage: unknown): number | undefined => {
  if (!usage || typeof usage !== "object") return undefined
  const report = usage as Record<string, unknown>
  const raw = report.raw
  if (raw && typeof raw === "object") {
    const total = (raw as Record<string, unknown>).total_tokens
    if (typeof total === "number" && Number.isFinite(total)) return total
  }
  const input = report.inputTokens
  const output = report.outputTokens
  const inputTotal = input && typeof input === "object" ? (input as Record<string, unknown>).total : undefined
  const outputTotal = output && typeof output === "object" ? (output as Record<string, unknown>).total : undefined
  if (typeof inputTotal === "number" && Number.isFinite(inputTotal) && typeof outputTotal === "number" && Number.isFinite(outputTotal)) return inputTotal + outputTotal
  const prompt = report.promptTokens
  const completion = report.completionTokens
  if (typeof prompt === "number" && Number.isFinite(prompt) && typeof completion === "number" && Number.isFinite(completion)) return prompt + completion
  return undefined
}

/**
 * Watch a stream for the provider's count.
 *
 * A streaming call reports its count with the stream's last part, which
 * arrives after the call has returned, so the settlement waits for it. The
 * parts are handed on unchanged: the tap reads, it never rewrites.
 */
const tapStreamForUsage = (
  source: ReadableStream<any>,
  caliber: Caliber.Interface,
  flow: string,
): ReadableStream<any> =>
  new ReadableStream({
    async start(controller) {
      const reader = source.getReader()
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          const billed = billedTokensOf((value as { usage?: unknown })?.usage)
          if (billed !== undefined) await Effect.runPromise(caliber.settle(MODEL_SCOPE, flow, billed))
          controller.enqueue(value)
        }
        controller.close()
      } catch (error) {
        controller.error(error)
        throw error
      } finally {
        reader.releaseLock()
      }
    },
    cancel(reason) {
      return source.cancel(reason)
    },
  })

/**
 * Settle a turn against the provider's own count, when the provider gave one.
 *
 * A non-streaming call reports its count on the result; a streaming one
 * reports it with the stream's last part, so the stream is tapped for it.
 * When the provider reports nothing the estimate stands, the documented
 * fallback.
 */
const settleIfBilled = async <A>(caliber: Caliber.Interface, flow: string, result: A): Promise<A> => {
  const billed = billedTokensOf((result as { usage?: unknown })?.usage)
  if (billed !== undefined) {
    await Effect.runPromise(caliber.settle(MODEL_SCOPE, flow, billed))
    return result
  }
  const stream = (result as { stream?: ReadableStream<any> })?.stream
  if (!stream) return result
  return { ...(result as object), stream: tapStreamForUsage(stream, caliber, flow) } as A
}

const governedCall = async <A>(
  caliber: Caliber.Interface,
  options: { prompt?: unknown },
  run: () => PromiseLike<A>,
  tin: Tin = "bulk",
  queue: FlowQueue,
  flow: string,
): Promise<A> => {
  if (!(await Effect.runPromise(caliber.isEnabled()))) return run()
  const pace = await Effect.runPromise(caliber.paceDelayMs(MODEL_SCOPE, tin, promptTokens(options), flow))
  // Reserved, not merely slept. `setTimeout` here left every concurrent caller
  // sleeping the same delay from the same instant, so they departed together and
  // the pace bought nothing; the queue makes each caller claim the next slot.
  return queue.enqueue(`${MODEL_SCOPE}\u0000${flow}`, pace, async () => {
    const start = Date.now()
    try {
      const result = await run()
      await Effect.runPromise(caliber.observe(MODEL_SCOPE, Date.now() - start))
      return await settleIfBilled(caliber, flow, result)
    } catch (error) {
      const status = statusOf(error)
      const kind = status === undefined ? null : lossKind(status)
      if (kind !== null) await Effect.runPromise(caliber.onLoss(MODEL_SCOPE, kind))
      throw error
    }
  })
}
const modelQueue = new FlowQueue()

/**
 * Wrap a model so its calls are governed, for SDKs that replace the `fetch`
 * they were given and therefore never reach `caliberFetch`.
 *
 * At this level the request headers are not visible, so the tin comes from the
 * binding's default rather than from the caller. Pass `"bulk"` when unsure: a
 * bulk call may be delayed, an interactive one may not.
 */
export function governedModel<M extends GovernableModel>(
  model: M,
  caliber: Caliber.Interface,
  options?: { tin?: Tin; flow?: string; queue?: FlowQueue },
): M {
  const tin = options?.tin ?? "bulk"
  const flow = options?.flow ?? "default"
  const queue = options?.queue ?? modelQueue
  return new Proxy(model, {
    get(target, prop, receiver) {
      if (prop === "doGenerate") {
        return (opts: any) => governedCall(caliber, opts, () => target.doGenerate(opts), tin, queue, flow)
      }
      if (prop === "doStream") {
        return (opts: any) => governedCall(caliber, opts, () => target.doStream(opts), tin, queue, flow)
      }
      return Reflect.get(target, prop, receiver)
    },
  }) as M
}

/**
 * A model wrapper bound to one governor.
 *
 * For call sites that wrap models where they are built, not where they are
 * called, a provider loader that selects its own model objects has no place to
 * thread the service through each call. The tin and flow are fixed here for the
 * same reason they are fixed in `governedModel`: at this level the request
 * headers are gone, so the binding's default is the only honest answer.
 */
export const governedModelFor =
  (caliber: Caliber.Interface, options?: { tin?: Tin; flow?: string; queue?: FlowQueue }) =>
  <M extends GovernableModel>(model: M): M =>
    governedModel(model, caliber, options)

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
  readonly tin?: Tin
  /** Default flow identity. Default `"default"`. */
  readonly flow?: string
  /** Per-request override hook; return `undefined` to use the defaults. */
  readonly classify?: (init: RequestInit | undefined) => { tin?: Tin; flow?: string } | undefined
}

const defaultsOf = (options: CaliberOptions | undefined): { tin: Tin; flow: string } => ({
  tin: options?.tin ?? "interactive",
  flow: options?.flow ?? "default",
})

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
export function withCaliber<S extends { fetch?: typeof fetch }, P>(
  factory: (settings: S) => P,
  settings: S | undefined,
  options: CaliberOptions | undefined,
  caliber: Caliber.Interface,
): P {
  const defaults = defaultsOf(options)
  const callerFetch = settings?.fetch
  const governed = caliberFetch(callerFetch ?? fetch, caliber)

  const stamped: typeof fetch = (async (input, init) => {
    const headers = new Headers(init?.headers)
    const decided = options?.classify?.(init)
    if (!headers.has(TIN_HEADER)) headers.set(TIN_HEADER, decided?.tin ?? defaults.tin)
    if (!headers.has(FLOW_HEADER)) headers.set(FLOW_HEADER, decided?.flow ?? defaults.flow)
    return governed(input, { ...init, headers })
  }) as typeof fetch

  return factory({ ...(settings ?? {}), fetch: stamped } as S)
}