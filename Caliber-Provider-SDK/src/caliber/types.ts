// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/** A traffic class: interactive (the human turn), bulk (background work), probe (cheap checks). */
export type Tin = "interactive" | "bulk" | "probe"

/** Why a send counts as loss: rate-limit (429), overload (503/504/529), or context-overflow. */
export type LossSignal = "rate-limit" | "overload" | "context-overflow"

/**
 * Faithful constants from the reference YeAH controller
 * (DnsEngine/YeahController.cs, port of InviZible's Kotlin YeahController).
 */
export const YEAH = {
  MIN_WINDOW: 1,
  MAX_WINDOW: 16,
  EWMA_ALPHA: 0.125,
  FREE_THRESH: 1.05,
  COMPETE_THRESH: 1.25,
  FAILOVER_THRESH: 3.0,
  PHI: 8,
  Q_MAX_FRAC: 0.5,
  GAMMA: 1.0,
  EPSILON_SHIFT: 3,
  RHO: 16,
  STCP_AI: 8,
  FLOOR_LEAK: 1.02,
} as const

/**
 * Faithful tin weights/depths from the reference CAKE scheduler
 * (DnsEngine/CakeScheduler.cs): Critical=4/High=8/Normal=16 with
 * weights 100/50/12.
 */
export const TIN_WEIGHT: Record<Tin, number> = {
  interactive: 100,
  bulk: 50,
  probe: 12,
}

/**
 * The user's own class weights, replacing the default 100 / 50 / 12.
 *
 * A missing field keeps the default. A declared weight is clamped at zero: a
 * negative declaration is a zero declaration, never a negative budget.
 *
 * Proved in `proofs/BucketShare.lean`: `weightClamp_nonpos`,
 * `weightClamp_int`, `shareOf_zero_total`, `shares_sum_le_pool`.
 */
export type CaliberWeights = Partial<Record<Tin, number>>

/**
 * The user's own class depths: how many flows a class may serve at once.
 *
 * A flow beyond its class's depth is shed, no share, no burst, which the rate
 * floor turns into a hard defer rather than a stall. The oldest flows keep their
 * share, so a fresh burst cannot evict the session it was meant to leave alone.
 *
 * Proved in `proofs/BucketShare.lean`: `served_le_depth` (depth zero
 * serves none), `weightClamp_nonpos`, `shares_sum_le_pool`.
 */
export type CaliberDepths = Partial<Record<Tin, number>>

/** How many flows each class serves at once by default; beyond depth, the newest flows shed. */
export const TIN_MAX_DEPTH: Record<Tin, number> = {
  interactive: 4,
  bulk: 8,
  probe: 16,
}

/** Per-scope counters: window, mode, last RTT, pace and loss counts, flow rate, tokens charged. */
export interface CaliberStats {
  readonly cwnd: number
  readonly mode: string
  readonly lastRttMs: number
  readonly pacedCount: number
  readonly lossCount: number
  readonly flowRatePerMin: number
  /** Tokens this scope has been charged for the turns it owns: the request
   * estimate at pace time, then the rest of the provider's own bill at
   * settlement, so a settled turn is charged the bill exactly once. One turn
   * belongs to one scope; a second scope holding a copy would spend the
   * cluster's shared budget twice. */
  readonly chargedTokens: number
}

/** The provider fence: the seven tuned bounds every scope is governed by (see TUNING_DERIVATION). */
export interface CaliberConfig {
  readonly sustainableTokensPerMin: number
  readonly burstAllowanceTokens: number
  readonly targetLatencyMs: number
  readonly codelSigmaMultiple: number
  readonly maxWindow: number
  readonly toolSizing: boolean
  readonly interactiveNeverPaced: boolean
}

/** The default fence, from the measured 604-token turn: 60 000/min sustained, 20 000 burst. */
export const DEFAULT_CALIBER_CONFIG: CaliberConfig = {
  sustainableTokensPerMin: 60_000,
  burstAllowanceTokens: 20_000,
  targetLatencyMs: 2_000,
  codelSigmaMultiple: 3,
  maxWindow: 16,
  toolSizing: false,
  interactiveNeverPaced: true,
}

/**
 * The tuning block: every configurable value with the derivation that earns it.
 *
 * A value with no derivation is a guess wearing a config file, so
 * `test/caliber-tuning.test.ts` refuses a block where any field lacks one, where
 * a derivation cites no source, or where an `unmeasured` value is not sitting at
 * its conservative default.
 *
 * `measured` names a file that produced the number; `proved` names a theorem in
 * `proofs/`; `unmeasured` means no measurement exists and the value stays at
 * the default that assumes the least.
 */
export interface TuningDerivation {
  readonly source: "measured" | "proved" | "unmeasured"
  readonly note: string
}

/** Every configurable value with the derivation that earns it: measured, proved, or honestly unmeasured. */
export const TUNING_DERIVATION: Record<keyof CaliberConfig, TuningDerivation> = {
  sustainableTokensPerMin: {
    source: "measured",
    note: "eval/README.md §3-4: the measured turn is 604 tokens (eval-billing.json); 60 000 tpm sustains one such turn per ~0.6 s and held time-to-first-byte to 2 863 ms while cost stayed within the model's own variance ($0.0001552 against unpaced $0.0001485). Proved floor: BucketShare.effRate_pos.",
  },
  burstAllowanceTokens: {
    source: "measured",
    note: "eval/README.md: one third of the 60 000 tpm budget, about 33 measured 604-token turns (20 000 / 604) of headroom before pacing engages. Proved ceiling: BucketShare.charge_le_burst, the bucket never holds more than the burst.",
  },
  targetLatencyMs: {
    source: "proved",
    note: "A cap, not a target: the target is clamp(3 * jitter, 50, this). CodelWelford.variance_nonneg proves the spread is always real; test/caliber-codel-target.test.ts measures a clean link at 50 ms and a noisy one wider, never past the cap.",
  },
  codelSigmaMultiple: {
    source: "proved",
    note: "How many sigmas of measured spread count as queueing: 3, the rule test/caliber-codel-target.test.ts proves, backed by CodelWelford.fold_m2_nonneg. This field was mis-wired as the old 32-sample interval, so production ran 32 sigmas while the test proved 3.",
  },
  maxWindow: {
    source: "proved",
    note: "The congestion family's lever: how far the window law may open. 16 is the reference's ceiling (YEAH.MAX_WINDOW). YeahWindow.run_inv keeps the window at or below the declared ceiling, YeahWindow.rateFor_le proves it never asks for more than the whole share, and YeahWindow.rateFor_mono proves a narrower window never offers a larger rate, so a preset can narrow it safely.",
  },
  toolSizing: {
    source: "unmeasured",
    note: "No measurement exists anywhere in the tree (only the config plumbing and service.ts sizingEnabled). It stays false precisely because nothing measured it; turning it on would be a guess.",
  },
  interactiveNeverPaced: {
    source: "proved",
    note: "Settlement.exempt_never_waits: an exempt send never waits, whatever the codel and the debt say (the charge still stands; only the wait is waived).",
  },
}

/**
 * The user's own envelope: a second, tighter set of the same kinds of bound the
 * provider sets. The engine takes the smaller of the two, so an envelope can
 * only tighten, never loosen, the fence it is nested inside.
 *
 * Absent fields inherit the fence unchanged. This is the one operation that was
 * missing from the user's surface: without it the user lives entirely inside the
 * provider's arithmetic.
 *
 * Proved in `proofs/EnvelopeNest.lean`.
 */
export interface CaliberEnvelope {
  /** The user's own ceiling on spend per minute, nested inside the fence's. */
  readonly budgetTokensPerMin?: number
  /** The user's own ceiling on a single burst, nested inside the fence's. */
  readonly burstAllowanceTokens?: number
  /** The longest the user will wait for a departure slot, nested inside the
   * engine's hard pace cap. Patience can only shorten a wait. */
  readonly patienceMs?: number
  /** The other half of patience: when a send would have been capped, do not
   * send it at all. Deferral only ever removes a send that was ALREADY being
   * capped, so turning it on cannot change a send that fits inside patience.
   * Proved in `proofs/Settlement.lean`. */
  readonly deferWhenCapped?: boolean
  /** The user's own class weights, replacing the default 100 / 50 / 12. */
  readonly weights?: CaliberWeights
}
