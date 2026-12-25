import { Context, Effect, Layer } from "effect";
import type { CaliberConfig, CaliberEnvelope, CaliberStats, LossSignal, Tin } from "./types.js";
export interface Interface {
    readonly paceDelayMs: (scope: string, tin: Tin, costTokens?: number, flow?: string) => Effect.Effect<number>;
    readonly settle: (scope: string, flow: string, billedTokens: number) => Effect.Effect<void>;
    readonly forgive: (scope: string, flow: string, costTokens: number) => Effect.Effect<void>;
    readonly observe: (scope: string, rttMs: number) => Effect.Effect<void>;
    readonly onLoss: (scope: string, kind: LossSignal) => Effect.Effect<void>;
    readonly windowOf: (scope: string) => Effect.Effect<number>;
    readonly isEnabled: () => Effect.Effect<boolean>;
    readonly sizingEnabled: () => Effect.Effect<boolean>;
    readonly stats: (scope: string) => Effect.Effect<CaliberStats | undefined>;
    readonly scopes: () => Effect.Effect<string[]>;
}
declare const Service_base: Context.ServiceClass<Service, "@opencode/LLM/Caliber", Interface>;
export declare class Service extends Service_base {
}
/**
 * The governor's numeric knobs, read from the environment AT USE TIME.
 *
 * `caliberConfig` above reads the same names through Effect's `Config`, and
 * Effect snapshots the environment when a layer is first built: measured, a
 * layer built once made every later `process.env` change invisible, so a test or
 * a long-lived process could not retune the governor without a restart. The
 * switch already reads live for that reason; these must match it, because a
 * frozen knob and a live switch disagree about the same configuration.
 *
 * Values are passed to `layerWith` as overrides, which win over the frozen
 * `Config` reading, so a caller that supplies these gets the live values.
 */
export declare function resolveCaliberConfig(env?: NodeJS.ProcessEnv): Partial<CaliberConfig>;
export declare const layer: Layer.Layer<Service, never, never>;
export declare const layerWith: (overrides?: Partial<CaliberConfig> & {
    enabled?: boolean;
}, envelope?: CaliberEnvelope) => Layer.Layer<Service, never, never>;
export declare const defaultLayer: Layer.Layer<Service, never, never>;
export * as Caliber from "./service.js";
//# sourceMappingURL=service.d.ts.map