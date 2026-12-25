module
public import Mathlib
public import BucketShare

-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/-!
# The envelope nesting rule (new formalisation, fragment 5)

Modelled from `src/caliber/envelope.ts`, read whole on 2026-12-25.
Written from the TypeScript, not from the previous Lean cover.

## Scope

In: the nesting function itself — an envelope can only tighten, one
above the fence changes nothing, nesting is idempotent and composes,
patience is the same law read at the hard cap — and the composition
the feature exists for: fair shares computed at a nested pool are
still bounded by the fence (fragment 2's bound at the nested pool).
Out: which fields a config carries beyond the two the envelope
touches, and declaration hygiene as such — see below.

Counterexample found by the probe before modelling, fixed in the code
first (2026-12-25): the original `tighten` was a bare `Math.min`, so a
NaN budget nested to a NaN pool and every subsequent pace delay
computed to zero (pacing silently dead under a declared envelope),
and a negative declaration nested to negative pools and patience.
The code now treats a non-finite declaration as no declaration and a
negative one as zero, the same discipline as weights and depths. The
model is therefore over `Nat` declarations — exactly what the clamp
delivers — with absence as `none`. The fence itself is assumed a
sane configuration; validating it belongs to the config schema, not
to this law.

Probed before modelling: honest declarations nested field-by-field
as documented; after the clamp, hostile declarations (-5, NaN,
Infinity) nest to 0 or the fence, and 50 sends of 100 000 tokens
under a NaN envelope pace at the cap again (2026-12-25).
-/

namespace EnvelopeNest

/-- `tighten`: absent declaration keeps the fence; a declared one
takes the smaller of the two. -/
public def tighten (fence : Nat) (declared : Option Nat) : Nat :=
  match declared with
  | none => fence
  | some d => min fence d

/-- An envelope can only tighten. -/
public theorem nest_le_fence : tighten fence declared ≤ fence := by
  cases declared with
  | none => exact le_refl _
  | some d => exact min_le_left _ _

/-- An envelope above the fence changes nothing. -/
public theorem nest_of_user_exceeds (h : fence ≤ d) :
    tighten fence (some d) = fence :=
  min_eq_left h

public theorem nest_none : tighten fence none = fence := by
  simp [tighten]

/-- Nesting the same declaration twice is nesting it once. -/
public theorem nest_idem : tighten (tighten fence declared) declared
    = tighten fence declared := by
  cases declared with
  | none => rfl
  | some d =>
      show min (min fence d) d = min fence d
      omega

/-- Two declarations compose to the tighter, in either order. -/
public theorem nest_nest :
    tighten (tighten fence (some a)) (some b) = tighten fence (some (min a b)) := by
  show min (min fence a) b = min fence (min a b)
  omega

public theorem nest_comm :
    tighten (tighten fence (some a)) (some b)
      = tighten (tighten fence (some b)) (some a) := by
  show min (min fence a) b = min (min fence b) a
  omega

/-- A tighter fence stays tighter after the same envelope. -/
public theorem nest_mono_fence (h : f₁ ≤ f₂) :
    tighten f₁ declared ≤ tighten f₂ declared := by
  cases declared with
  | none => exact h
  | some d => exact min_le_min h (le_refl d)

/-- A tighter declaration nests tighter inside the same fence. -/
public theorem nest_mono_declared (h : a ≤ b) :
    tighten fence (some a) ≤ tighten fence (some b) :=
  min_le_min (le_refl fence) h

/-- The two fields the envelope touches, nested together. -/
public structure Pool where
  sustainable : Nat
  burst : Nat
deriving DecidableEq, Repr

public def nestPool (fence : Pool) (budget burst : Option Nat) : Pool :=
  { sustainable := tighten fence.sustainable budget,
    burst := tighten fence.burst burst }

public theorem nestPool_le_fence :
    (nestPool fence budget burst).sustainable ≤ fence.sustainable
    ∧ (nestPool fence budget burst).burst ≤ fence.burst :=
  ⟨nest_le_fence, nest_le_fence⟩

/-- Patience is the same law read at the hard cap: it can only shorten
a wait, and a declaration above the cap is the cap. -/
public theorem patience_never_increases :
    tighten hardCap declared ≤ hardCap :=
  nest_le_fence

public theorem patience_of_user_exceeds (h : hardCap ≤ d) :
    tighten hardCap (some d) = hardCap :=
  nest_of_user_exceeds h

/-- The composition the feature exists for: shares taken at the nested
pool still sum to no more than the fence itself. -/
public theorem envelope_shares_le_fence (ws : List Nat) :
    (ws.map (fun w => BucketShare.shareOf (tighten fence declared) w ws.sum)).sum
      ≤ fence :=
  le_trans (BucketShare.shares_sum_le_pool ws) nest_le_fence

-- Counterexample checks (rung 3):
example : tighten 60000 (some 9000000) = 60000 := by decide
example : tighten 60000 (some 0) = 0 := by decide
example : tighten 10000 (some 250) = 250 := by decide

end EnvelopeNest
