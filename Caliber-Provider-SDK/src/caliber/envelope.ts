// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { CaliberConfig, CaliberEnvelope } from "./types.js"

/**
 * The user's envelope, nested inside the provider's fence.
 *
 * The provider sets the window. The user distributes inside it, and may declare
 * a second, tighter set of the same kinds of bound: their own budget, their own
 * burst, their own patience. This function takes the smaller of the two, field
 * by field, which is the whole of the nesting rule.
 *
 * One consequence is the point of the feature: an envelope ABOVE the fence
 * changes nothing. There is no value a user can declare that buys past the
 * provider's edge.
 *
 * Proved in `proofs/EnvelopeNest.lean`: `nest_le_fence`,
 * `nest_of_user_exceeds`, `nest_idem`, `nest_nest`, and
 * `envelope_shares_le_fence` — the partition law reused at the nested pool and
 * still bounded by the fence.
 */
export function nestEnvelope(fence: CaliberConfig, envelope?: CaliberEnvelope): CaliberConfig {
  if (!envelope) return fence
  return {
    ...fence,
    sustainableTokensPerMin: tighten(fence.sustainableTokensPerMin, envelope.budgetTokensPerMin),
    burstAllowanceTokens: tighten(fence.burstAllowanceTokens, envelope.burstAllowanceTokens),
  }
}

/**
 * The longest this user will wait, nested inside the engine's hard cap.
 *
 * Patience replaces the hard cap with the smaller of the two, so a declared
 * patience can only shorten a wait. Proved as `patience_never_increases` and
 * `patience_of_user_exceeds`.
 */
export function patienceOf(envelope: CaliberEnvelope | undefined, hardCapMs: number): number {
  const declared = envelope?.patienceMs
  if (declared === undefined || !Number.isFinite(declared)) return hardCapMs
  return Math.min(hardCapMs, Math.max(0, declared))
}

// A declaration must be usable before it may tighten anything: Math.min is
// not defensive, and an unclamped NaN nested to a NaN pool after which every
// pace delay computed to zero — pacing silently dead under a declared
// envelope (fragment-5 probe, 2026-12-25). A non-finite declaration is no
// declaration; a negative one tightens to zero, bounded and dead, exactly
// as a negative weight or depth does.
const tighten = (fence: number, declared: number | undefined): number =>
  declared === undefined || !Number.isFinite(declared)
    ? fence
    : Math.min(fence, Math.max(0, declared))
