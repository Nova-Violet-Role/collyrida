// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/**
 * The provider factory seam: build a governed provider from any
 * upstream factory, with the adapter seam wired in.
 *
 * @module
 */

import { Effect } from "effect"
import { Caliber } from "../service.ts"
import { DEFAULT_CALIBER_CONFIG } from "../types.ts"
import { caliberFetch, governedModel, FlowQueue, TIN_HEADER, FLOW_HEADER } from "./caliber-adapter.ts"
import type { CaliberOptions, StreamSample } from "./caliber-adapter.ts"
import type { CaliberEnvelope, Tin } from "../types.ts"

/** The subset of an AI SDK provider this factory reads and wraps. */
export interface GovernableProvider {
  readonly specificationVersion?: string
  readonly languageModel: (id: string) => any
  readonly embeddingModel?: (id: string) => any
  readonly imageModel?: (id: string) => any
  readonly chat?: (id: string) => any
  readonly responses?: (id: string) => any
  readonly [key: string]: any
}

/** A provider factory, as the AI SDK packages export them. */
export type UpstreamFactory = (settings: any) => GovernableProvider

/** Options for a governed provider: upstream settings plus the Caliber options. */
export interface CaliberProviderOptions extends CaliberOptions {
  /** The provider name; the loader passes `model.providerID` here. */
  readonly name: string
  /**
   * The provider to govern: a factory, or an imported module namespace whose
   * `create*` export is used. NOT a package name, the loader calls this factory
   * without awaiting, so a runtime import would hand back a promise. For a jsonc
   * entry, point at `adapter/provider-openai` or
   * `adapter/provider-openai-compatible`, which import their SDK statically.
   */
  readonly upstream?: UpstreamFactory | Record<string, unknown>
  /**
   * Turns on the stream tap for this provider's traffic.
   *
   * The factory builds the fetch its traffic actually uses, so the tap has to be
   * an option here: a wrapper created outside is bypassed. Cost is zero when
   * absent, the body is handed back exactly as it arrived.
   */
  readonly onStream?: (sample: StreamSample) => void
  /**
   * Asks the tap to keep what it saw, so what the provider sent can be compared
   * against what the application received.
   */
  readonly collect?: boolean
  /**
   * The user's own envelope: their own budget, burst and patience, nested
   * inside the provider's window. An envelope can only tighten, a value above
   * the window changes nothing.
   *
   * Proved in `proofs/EnvelopeNest.lean`.
   */
  readonly envelope?: CaliberEnvelope
  /** Anything else is passed to the upstream factory untouched. */
  readonly [key: string]: unknown
}

/**
 * The provider factory the opencode loader calls.
 *
 * `provider.ts:1902` does exactly this:
 *
 *   const fn = mod[Object.keys(mod).find((key) => key.startsWith("create"))!]
 *   const loaded = fn({ name: model.providerID, ...options })
 *
 * So the exported name must start with `create`, and the function must take ONE
 * options object. This is that function: it resolves the provider's own SDK,
 * installs the governed fetch, and wraps every model so pacing, RTT observation
 * and loss reporting happen for the provider's own traffic.
 *
 * Caliber is the ADAPTER here, not a replacement: the upstream SDK still speaks
 * to the provider, and the governor sits between it and the wire.
 */
export function createCaliber(options: CaliberProviderOptions): GovernableProvider {
  const { name, upstream, tin, flow, classify, onStream, collect, envelope, ...rest } = options
  if (!upstream) {
    throw new Error("createCaliber: an `upstream` factory (or module namespace) is required")
  }

  const factory = resolveFactory(upstream)
  const service = caliberService(envelope)
  const queue = new FlowQueue()
  // Compose under the caller's transport, never replace it. The loader installs
  // its own fetch before it calls a provider factory, that is where the chunk,
  // header and SSE timeouts live, so a governor built on `globalThis.fetch`
  // would silently remove every timeout the loader applied.
  const callerFetch = rest.fetch
  const governed = caliberFetch(
    typeof callerFetch === "function" ? (callerFetch as typeof fetch) : globalThis.fetch,
    service,
    queue,
    onStream ? { onStream, collect, chargeTokens: false } : { chargeTokens: false },
  )
  const defaults = { tin: (tin ?? "interactive") as Tin, flow: flow ?? name }

  // Stamp the tin and flow so the governor knows the traffic class without the
  // caller having to. A caller's own values win.
  const stamped: typeof fetch = (async (input, init) => {
    const headers = new Headers(init?.headers)
    const decided = classify?.(init)
    if (!headers.has(TIN_HEADER)) headers.set(TIN_HEADER, decided?.tin ?? defaults.tin)
    if (!headers.has(FLOW_HEADER)) headers.set(FLOW_HEADER, decided?.flow ?? defaults.flow)
    return governed(input, { ...init, headers })
  }) as typeof fetch

  const provider = factory({ name, ...rest, fetch: stamped })

  // Wrap each model factory so a provider that replaces its own fetch (the
  // ai-gateway family) is still governed. Getters stay live through the proxy.
  //
  // `chargeTokens: false` because this function attaches BOTH seams to every
  // turn, and the turn's tokens belong to exactly one scope. The fetch seam
  // keeps the endpoint's window, round-trip and CoDel; the model seam holds the
  // spend, because the provider's bill arrives only with the model result.
  // Charging at both put one turn in two scopes, and `Cluster` bounds their sum.
  const modelKeys = new Set(["languageModel", "embeddingModel", "imageModel", "chat", "responses", "completion"])
  return new Proxy(provider, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      if (typeof value !== "function" || typeof prop !== "string" || !modelKeys.has(prop)) return value
      return (id: string) => governedModel(value.call(target, id), service, { tin: defaults.tin, flow: defaults.flow })
    },
  }) as GovernableProvider
}

/** Accept a factory directly, or a module namespace carrying a `create*` export. */
function resolveFactory(upstream: UpstreamFactory | Record<string, unknown>): UpstreamFactory {
  if (typeof upstream === "function") return upstream as UpstreamFactory
  const key = Object.keys(upstream).find((k) => k.startsWith("create"))
  const candidate = key ? (upstream as Record<string, unknown>)[key] : undefined
  if (typeof candidate !== "function") {
    throw new Error("createCaliber: the upstream module has no export whose name starts with `create`")
  }
  return candidate as UpstreamFactory
}

/**
 * The governor service for this provider.
 *
 * Built once per process from `DEFAULT_CALIBER_CONFIG`. Presence of the provider
 * entry in the config IS the switch: there is no environment variable to set,
 * and none that can turn it off. A caller that needs a governor it never feeds
 * passes its own Layer, that is the only other way off.
 */
let service: Caliber.Interface | undefined

/**
 * The governor service for this provider.
 *
 * A provider that declares an envelope gets its OWN service, because two
 * providers with different envelopes must not share one governor, a shared
 * service would silently apply the first provider's envelope to the second.
 * Cached by envelope signature so repeated lookups cost nothing.
 */
const enveloped = new Map<string, Caliber.Interface>()

/** A ready Caliber service over a fresh governor, optionally inside an envelope. */
export function caliberService(envelope?: CaliberEnvelope): Caliber.Interface {
  if (envelope) {
    const key = JSON.stringify([
      envelope.budgetTokensPerMin,
      envelope.burstAllowanceTokens,
      envelope.patienceMs,
      envelope.weights,
    ])
    const cached = enveloped.get(key)
    if (cached) return cached
    const built = Effect.runSync(
      Effect.provide(Caliber.Service, Caliber.layerWith({ ...Caliber.resolveCaliberConfig() }, envelope)),
    )
    enveloped.set(key, built)
    return built
  }
  if (service) return service
  // Live-read the knobs, then pass them as overrides. `layerWith` would otherwise
  // fall back to Effect's `Config`, which snapshots the environment at the first
  // layer build and freezes every knob for the life of the process.
  service = Effect.runSync(
    Effect.provide(Caliber.Service, Caliber.layerWith({ ...Caliber.resolveCaliberConfig() })),
  )
  return service
}

/** Reset the cached service. Tests only. */
export function resetCaliberService(): void {
  service = undefined
  enveloped.clear()
}

// The seam itself, re-exported here so a consumer that reaches this module for
// the factory also gets the fetch and model wrappers it needs, one import path
// for one adapter. A caller that only wants the seam can still take it alone.
export { caliberFetch, governedModel, governedModelFor, FlowQueue, TIN_HEADER, FLOW_HEADER, MODEL_SCOPE, RETRYABLE_STATUS } from "./caliber-adapter.ts"
export type { CaliberOptions, GovernableModel } from "./caliber-adapter.ts"
