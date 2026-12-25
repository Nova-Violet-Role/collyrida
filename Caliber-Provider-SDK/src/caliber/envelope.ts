// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { CaliberConfig, CaliberEnvelope } from "./types"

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
 * Proved in `lean-cover/CaliberEnvelope.lean`: `nest_le_fence`,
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
  if (declared === undefined) return hardCapMs
  return Math.min(hardCapMs, declared)
}

const tighten = (fence: number, declared: number | undefined): number =>
  declared === undefined ? fence : Math.min(fence, declared)
