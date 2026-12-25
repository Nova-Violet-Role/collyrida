// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
/**
 * The provider factory seam: build a governed provider from any
 * upstream factory, with the adapter seam wired in.
 *
 * @module
 */
import { Effect } from "effect";
import { Caliber } from "../service.js";
import { DEFAULT_CALIBER_CONFIG } from "../types.js";
import { caliberFetch, governedModel, FlowQueue, TIN_HEADER, FLOW_HEADER } from "./caliber-adapter.js";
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
export function createCaliber(options) {
    const { name, upstream, tin, flow, classify, onStream, collect, envelope, ...rest } = options;
    if (!upstream) {
        throw new Error("createCaliber: an `upstream` factory (or module namespace) is required");
    }
    const factory = resolveFactory(upstream);
    const service = caliberService(envelope);
    const queue = new FlowQueue();
    // Compose under the caller's transport, never replace it. The loader installs
    // its own fetch before it calls a provider factory, that is where the chunk,
    // header and SSE timeouts live, so a governor built on `globalThis.fetch`
    // would silently remove every timeout the loader applied.
    const callerFetch = rest.fetch;
    const governed = caliberFetch(typeof callerFetch === "function" ? callerFetch : globalThis.fetch, service, queue, onStream ? { onStream, collect, chargeTokens: false } : { chargeTokens: false });
    const defaults = { tin: (tin ?? "interactive"), flow: flow ?? name };
    // Stamp the tin and flow so the governor knows the traffic class without the
    // caller having to. A caller's own values win.
    const stamped = (async (input, init) => {
        const headers = new Headers(init?.headers);
        const decided = classify?.(init);
        if (!headers.has(TIN_HEADER))
            headers.set(TIN_HEADER, decided?.tin ?? defaults.tin);
        if (!headers.has(FLOW_HEADER))
            headers.set(FLOW_HEADER, decided?.flow ?? defaults.flow);
        return governed(input, { ...init, headers });
    });
    const provider = factory({ name, ...rest, fetch: stamped });
    // Wrap each model factory so a provider that replaces its own fetch (the
    // ai-gateway family) is still governed. Getters stay live through the proxy.
    //
    // `chargeTokens: false` because this function attaches BOTH seams to every
    // turn, and the turn's tokens belong to exactly one scope. The fetch seam
    // keeps the endpoint's window, round-trip and CoDel; the model seam holds the
    // spend, because the provider's bill arrives only with the model result.
    // Charging at both put one turn in two scopes, and `Cluster` bounds their sum.
    const modelKeys = new Set(["languageModel", "embeddingModel", "imageModel", "chat", "responses", "completion"]);
    return new Proxy(provider, {
        get(target, prop, receiver) {
            const value = Reflect.get(target, prop, receiver);
            if (typeof value !== "function" || typeof prop !== "string" || !modelKeys.has(prop))
                return value;
            return (id) => governedModel(value.call(target, id), service, { tin: defaults.tin, flow: defaults.flow });
        },
    });
}
/** Accept a factory directly, or a module namespace carrying a `create*` export. */
function resolveFactory(upstream) {
    if (typeof upstream === "function")
        return upstream;
    const key = Object.keys(upstream).find((k) => k.startsWith("create"));
    const candidate = key ? upstream[key] : undefined;
    if (typeof candidate !== "function") {
        throw new Error("createCaliber: the upstream module has no export whose name starts with `create`");
    }
    return candidate;
}
/**
 * The governor service for this provider.
 *
 * Built once per process from `DEFAULT_CALIBER_CONFIG`. Presence of the provider
 * entry in the config IS the switch: there is no environment variable to set,
 * and none that can turn it off. A caller that needs a governor it never feeds
 * passes its own Layer, that is the only other way off.
 */
let service;
/**
 * The governor service for this provider.
 *
 * A provider that declares an envelope gets its OWN service, because two
 * providers with different envelopes must not share one governor, a shared
 * service would silently apply the first provider's envelope to the second.
 * Cached by envelope signature so repeated lookups cost nothing.
 */
const enveloped = new Map();
/** A ready Caliber service over a fresh governor, optionally inside an envelope. */
export function caliberService(envelope) {
    if (envelope) {
        const key = JSON.stringify([
            envelope.budgetTokensPerMin,
            envelope.burstAllowanceTokens,
            envelope.patienceMs,
            envelope.weights,
        ]);
        const cached = enveloped.get(key);
        if (cached)
            return cached;
        const built = Effect.runSync(Effect.provide(Caliber.Service, Caliber.layerWith({ ...Caliber.resolveCaliberConfig() }, envelope)));
        enveloped.set(key, built);
        return built;
    }
    if (service)
        return service;
    // Live-read the knobs, then pass them as overrides. `layerWith` would otherwise
    // fall back to Effect's `Config`, which snapshots the environment at the first
    // layer build and freezes every knob for the life of the process.
    service = Effect.runSync(Effect.provide(Caliber.Service, Caliber.layerWith({ ...Caliber.resolveCaliberConfig() })));
    return service;
}
/** Reset the cached service. Tests only. */
export function resetCaliberService() {
    service = undefined;
    enveloped.clear();
}
// The seam itself, re-exported here so a consumer that reaches this module for
// the factory also gets the fetch and model wrappers it needs, one import path
// for one adapter. A caller that only wants the seam can still take it alone.
export { caliberFetch, governedModel, governedModelFor, FlowQueue, TIN_HEADER, FLOW_HEADER, MODEL_SCOPE, RETRYABLE_STATUS } from "./caliber-adapter.js";
//# sourceMappingURL=provider.js.map