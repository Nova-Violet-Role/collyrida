module
public import Mathlib
public import CaliberGovernor

/-!
Lean cover for the USER ENVELOPE: the user's own budget, burst and patience,
nested inside the provider's fence.

`CaliberGovernor.lean` proves the fence: the partition law `share_sum_le_pool`
holds for any pool, and the pace is capped at `MAX_PACE_MS`. This file proves
the thing the product claims on top of that fence, and it is one sentence:

  **a user envelope can only tighten, never loosen.**

Three consequences are stated here, and each is load-bearing:

  * `nest_le_fence` — the nested bound never exceeds the fence. The engine takes
    the smaller of the two, so there is no input for which a user envelope buys
    more than the provider allows.
  * `nest_of_user_exceeds` — an envelope ABOVE the fence is ignored entirely.
    This is the "no one gains at each other's back" property stated as a
    theorem rather than as a promise in a document.
  * `envelope_shares_le_fence` — even after the user distributes across their
    own flows, the sum of the shares still cannot exceed the FENCE, not merely
    the envelope. The partition law is reused, not re-proved.

The patience half is the same shape: patience replaces the hard pace cap with
the smaller of the two, so `patience_never_increases` says a declared patience
cannot make a wait longer than the hard cap already allows. Patience is a user's
own ceiling on waiting, and it is still a ceiling.
-/

namespace CaliberEnvelope

open CaliberGovernor (share MAX_PACE_MS)

/-- The nested bound: the smaller of the provider's fence and the user's own
    envelope. `nestEnvelope` in `src/caliber/envelope.ts` is this function,
    field by field. -/
public def nest (fence user : Nat) : Nat := min fence user

/-- The nested bound never exceeds the fence. There is no user value that buys
    past the provider's edge. -/
public theorem nest_le_fence (fence user : Nat) : nest fence user ≤ fence :=
  Nat.min_le_left _ _

/-- An envelope at or above the fence is ignored: the fence is the fence. -/
public theorem nest_of_user_exceeds (fence user : Nat) (h : fence ≤ user) :
    nest fence user = fence :=
  Nat.min_eq_left h

/-- Nesting is idempotent: declaring the fence as your envelope changes nothing. -/
public theorem nest_idem (fence : Nat) : nest fence fence = fence :=
  Nat.min_self fence

/-- Nesting composes: two envelopes in sequence are the tighter one. A user who
    declares a budget and then a tighter budget is held to the tighter one, and
    never to their sum. -/
public theorem nest_nest (fence a b : Nat) : nest (nest fence a) b = nest fence (min a b) := by
  simp [nest, Nat.min_assoc]

/-- The partition law, applied to the nested pool and bounded by the FENCE.
    This is `CaliberGovernor.share_sum_le_pool` instantiated at the envelope,
    then closed through `nest_le_fence`: the user's distribution happens inside
    their envelope, and their envelope happens inside the provider's fence, so
    the whole distribution is bounded by the fence. -/
public theorem envelope_shares_le_fence (fence user total : Nat) (htotal : 0 < total)
    (ws : List Nat) (h : ws.sum = total) :
    (ws.map (fun w => share (nest fence user) w total)).sum ≤ fence := by
  have hpartition : (ws.map (fun w => share (nest fence user) w total)).sum ≤ nest fence user :=
    CaliberGovernor.share_sum_le_pool (nest fence user) total htotal ws h
  exact Nat.le_trans hpartition (nest_le_fence fence user)

/-- The pace with a declared cap. `governor.ts` composes the delay as
    `min cap (max codel deficit)`; a user's patience replaces `cap` with
    `min cap patience`. -/
public def cappedPace (cap codel deficit : Nat) : Nat := min cap (max codel deficit)

/-- A declared patience never makes a wait longer than the hard cap already
    allows. Patience can only shorten. -/
public theorem patience_never_increases (hard codel deficit patience : Nat) :
    cappedPace (min hard patience) codel deficit ≤ cappedPace hard codel deficit := by
  simp only [cappedPace]
  omega

/-- The capped pace is bounded by the cap, whichever cap is in force. -/
public theorem cappedPace_le_cap (cap codel deficit : Nat) :
    cappedPace cap codel deficit ≤ cap :=
  Nat.min_le_left _ _

/-- A user patience above the hard cap is ignored: the hard cap still binds. -/
public theorem patience_of_user_exceeds (hard patience : Nat) (h : hard ≤ patience) :
    min hard patience = hard :=
  Nat.min_eq_left h

end CaliberEnvelope
