// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { Config, Context, Effect, Layer } from "effect"
import { Governor } from "./governor.ts"
import type { CaliberConfig, CaliberEnvelope, CaliberStats, LossSignal, Tin } from "./types.ts"
import { DEFAULT_CALIBER_CONFIG } from "./types.ts"

/** The Effect service surface: pace, settle, forgive, observe, loss, window, stats. */
export interface Interface {
  readonly paceDelayMs: (scope: string, tin: Tin, costTokens?: number, flow?: string) => Effect.Effect<number>
  readonly settle: (scope: string, flow: string, billedTokens: number) => Effect.Effect<void>
  readonly forgive: (scope: string, flow: string, costTokens: number) => Effect.Effect<void>
  readonly observe: (scope: string, rttMs: number) => Effect.Effect<void>
  readonly onLoss: (scope: string, kind: LossSignal) => Effect.Effect<void>
  readonly windowOf: (scope: string) => Effect.Effect<number>
  readonly isEnabled: () => Effect.Effect<boolean>
  readonly sizingEnabled: () => Effect.Effect<boolean>
  readonly stats: (scope: string) => Effect.Effect<CaliberStats | undefined>
  readonly scopes: () => Effect.Effect<string[]>
}

const ServiceBase: Context.ServiceClass<Service, "@opencode/LLM/Caliber", Interface> = Context.Service<Service, Interface>()("@opencode/LLM/Caliber")

/**
 * The Caliber service tag: how Effect code asks for the governor.
 *
 * The base is extracted into a variable because a call in the extends
 * clause is opaque to fast type checking (JSR slow types).
 */
export class Service extends ServiceBase {}

const caliberConfig = Config.all({
  sustainableTokensPerMin: Config.number("OPENCODE_CALIBER_SUSTAINABLE_TPM").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.sustainableTokensPerMin),
  ),
  burstAllowanceTokens: Config.number("OPENCODE_CALIBER_BURST").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.burstAllowanceTokens),
  ),
  targetLatencyMs: Config.number("OPENCODE_CALIBER_TARGET_LATENCY_MS").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.targetLatencyMs),
  ),
  codelSigmaMultiple: Config.number("OPENCODE_CALIBER_CODEL_SIGMA").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.codelSigmaMultiple),
  ),
  maxWindow: Config.number("OPENCODE_CALIBER_MAX_WINDOW").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.maxWindow),
  ),
  toolSizing: Config.boolean("OPENCODE_CALIBER_TOOL_SIZING").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.toolSizing),
  ),
  interactiveNeverPaced: Config.boolean("OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED").pipe(
    Config.withDefault(DEFAULT_CALIBER_CONFIG.interactiveNeverPaced),
  ),
})

// The one rule for whether the governor runs.
//
// Presence of the provider entry in the config IS the switch: an entry either
// names the Caliber adapter or it does not, and the adapter builds this service
// when it is used. There is no environment variable that can enable or disable
// the governor, because a stale OPENCODE_CALIBER in a shell profile would then
// govern traffic against the operator's config, and a variable that can turn a
// safety layer off is a variable that will.
//
// The only other way off is a Layer override, which exists for tests and for an
// embedding host that wants a governor it never feeds. It is read when it is
// used, not when the layer is built, so a caller that flips it sees the change
// on the next call rather than at the next construction.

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
export function resolveCaliberConfig(env: NodeJS.ProcessEnv = process.env): Partial<CaliberConfig> {
  const num = (key: string, fallback: number): number => {
    const raw = env[key]?.trim()
    if (!raw) return fallback
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  const bool = (key: string, fallback: boolean): boolean => {
    const raw = env[key]?.trim().toLowerCase()
    if (!raw) return fallback
    return raw === "true" || raw === "1"
  }
  return {
    sustainableTokensPerMin: num(
      "OPENCODE_CALIBER_SUSTAINABLE_TPM",
      DEFAULT_CALIBER_CONFIG.sustainableTokensPerMin,
    ),
    burstAllowanceTokens: num("OPENCODE_CALIBER_BURST", DEFAULT_CALIBER_CONFIG.burstAllowanceTokens),
    targetLatencyMs: num("OPENCODE_CALIBER_TARGET_LATENCY_MS", DEFAULT_CALIBER_CONFIG.targetLatencyMs),
    codelSigmaMultiple: num("OPENCODE_CALIBER_CODEL_SIGMA", DEFAULT_CALIBER_CONFIG.codelSigmaMultiple),
    maxWindow: num("OPENCODE_CALIBER_MAX_WINDOW", DEFAULT_CALIBER_CONFIG.maxWindow),
    toolSizing: bool("OPENCODE_CALIBER_TOOL_SIZING", DEFAULT_CALIBER_CONFIG.toolSizing),
    interactiveNeverPaced: bool(
      "OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED",
      DEFAULT_CALIBER_CONFIG.interactiveNeverPaced,
    ),
  }
}

const disabledStats: CaliberStats = {
  cwnd: 0,
  mode: "disabled",
  lastRttMs: 0,
  pacedCount: 0,
  lossCount: 0,
  flowRatePerMin: 0,
  chargedTokens: 0,
}

const makeService = (cfg: CaliberConfig, enabledOverride?: boolean, envelope?: CaliberEnvelope) => {
  const governor = new Governor(cfg, Date.now, envelope)
  const enabled = () => enabledOverride ?? true
  return Service.of({
    paceDelayMs: (scope, tin, costTokens = 0, flow = "") =>
      Effect.sync(() => (enabled() ? governor.paceDelayMs(scope, tin, costTokens, flow) : 0)),
    settle: (scope, flow, billedTokens) =>
      Effect.sync(() => {
        if (enabled()) governor.settle(scope, flow, billedTokens)
      }),
    forgive: (scope, flow, costTokens) =>
      Effect.sync(() => {
        if (enabled()) governor.forgive(scope, flow, costTokens)
      }),
    observe: (scope, rttMs) =>
      Effect.sync(() => {
        if (enabled()) governor.observe(scope, rttMs)
      }),
    onLoss: (scope, kind) =>
      Effect.sync(() => {
        if (enabled()) governor.onLoss(scope, kind)
      }),
    windowOf: (scope) => Effect.sync(() => (enabled() ? governor.windowOf(scope) : 0)),
    isEnabled: () => Effect.sync(() => enabled()),
    sizingEnabled: () => Effect.sync(() => enabled() && cfg.toolSizing),
    stats: (scope) => Effect.sync(() => (enabled() ? governor.stats(scope) : disabledStats)),
    scopes: () => Effect.sync(() => (enabled() ? governor.scopes() : [])),
  })
}

/** The service layer built from OPENCODE_CALIBER_* configuration. */
export const layer: Layer.Layer<Service> = Layer.effect(Service, Effect.gen(function* () {
  const cfg = yield* caliberConfig.pipe(Effect.orDie)
  return makeService({ ...DEFAULT_CALIBER_CONFIG, ...cfg })
}))

/** The service layer with explicit overrides and an optional user envelope. */
export const layerWith = (overrides: Partial<CaliberConfig> & { enabled?: boolean } = {}, envelope?: CaliberEnvelope): Layer.Layer<Service> =>
  Layer.effect(Service, Effect.gen(function* () {
    const cfg = yield* caliberConfig.pipe(Effect.orDie)
    const { enabled, ...rest } = overrides
    return makeService({ ...DEFAULT_CALIBER_CONFIG, ...cfg, ...rest }, enabled, envelope)
  }))

/** The default wiring under its other name: the same layer as `layer`. */
export const defaultLayer = layer

/** The Caliber service namespace, for hosts that address the service as Caliber.Service. */
export * as Caliber from "./service.ts"
