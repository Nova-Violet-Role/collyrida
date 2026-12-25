/**
 * The provider factory seam: build a governed provider from any
 * upstream factory, with the adapter seam wired in.
 *
 * @module
 */
import { Caliber } from "../service.ts";
import type { CaliberOptions, StreamSample } from "./caliber-adapter.ts";
import type { CaliberEnvelope } from "../types.ts";
/** The subset of an AI SDK provider this factory reads and wraps. */
export interface GovernableProvider {
    readonly specificationVersion?: string;
    readonly languageModel: (id: string) => any;
    readonly embeddingModel?: (id: string) => any;
    readonly imageModel?: (id: string) => any;
    readonly chat?: (id: string) => any;
    readonly responses?: (id: string) => any;
    readonly [key: string]: any;
}
/** A provider factory, as the AI SDK packages export them. */
export type UpstreamFactory = (settings: any) => GovernableProvider;
/** Options for a governed provider: upstream settings plus the Caliber options. */
export interface CaliberProviderOptions extends CaliberOptions {
    /** The provider name; the loader passes `model.providerID` here. */
    readonly name: string;
    /**
     * The provider to govern: a factory, or an imported module namespace whose
     * `create*` export is used. NOT a package name, the loader calls this factory
     * without awaiting, so a runtime import would hand back a promise. For a jsonc
     * entry, point at `adapter/provider-openai` or
     * `adapter/provider-openai-compatible`, which import their SDK statically.
     */
    readonly upstream?: UpstreamFactory | Record<string, unknown>;
    /**
     * Turns on the stream tap for this provider's traffic.
     *
     * The factory builds the fetch its traffic actually uses, so the tap has to be
     * an option here: a wrapper created outside is bypassed. Cost is zero when
     * absent, the body is handed back exactly as it arrived.
     */
    readonly onStream?: (sample: StreamSample) => void;
    /**
     * Asks the tap to keep what it saw, so what the provider sent can be compared
     * against what the application received.
     */
    readonly collect?: boolean;
    /**
     * The user's own envelope: their own budget, burst and patience, nested
     * inside the provider's window. An envelope can only tighten, a value above
     * the window changes nothing.
     *
     * Proved in `proofs/EnvelopeNest.lean`.
     */
    readonly envelope?: CaliberEnvelope;
    /** Anything else is passed to the upstream factory untouched. */
    readonly [key: string]: unknown;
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
export declare function createCaliber(options: CaliberProviderOptions): GovernableProvider;
/** A ready Caliber service over a fresh governor, optionally inside an envelope. */
export declare function caliberService(envelope?: CaliberEnvelope): Caliber.Interface;
/** Reset the cached service. Tests only. */
export declare function resetCaliberService(): void;
export { caliberFetch, governedModel, governedModelFor, FlowQueue, TIN_HEADER, FLOW_HEADER, MODEL_SCOPE, RETRYABLE_STATUS } from "./caliber-adapter.ts";
export type { CaliberOptions, GovernableModel } from "./caliber-adapter.ts";
