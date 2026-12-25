module
public import Mathlib

-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/-!
# Settlement: what is billed is what is paced (new formalisation, fragment 6)

Modelled from `src/caliber/governor.ts` (`pace`, `settle`, `forgive`)
and `src/caliber/adapter/caliber-adapter.ts` (`billedTokensOf`), read
whole on 2026-12-25. Written from the TypeScript, not from the
previous Lean cover.

## Scope

In: the pending-charge state machine (a turn in flight carries
`some pending`; the distinction between `none` and `some 0` is the
code's own), the turn-charge identity, forgive as a bounded release
that keeps the lifetime counter exact, the defer rule (only a send
already beyond patience may be deferred; a fitting send is never
deferred and its delay never exceeds patience), and the billed
count's read order (wire total, then the two SDK halves, then
nothing).
Out: the bucket drain the settle feeds (fragment 2), stream tapping,
and how the estimate is computed from a prompt.

Counterexample found by the probe before modelling, fixed in the code
first (2026-12-25): `Math.max`/`Math.min` pass NaN through, so a NaN
bill charged NaN into `chargedTokens` permanently and an infinite
bill charged Infinity; the halves in `billedTokensOf` were typed as
numbers without a finiteness check. The governor now admits only
usable counts (finite, not below zero) at `pace`, `settle` and
`forgive`, and an unusable bill is no report — the estimate stands
and the turn stays open. The model is over `Nat` counts, which is
what that discipline delivers; Nat subtraction is exactly the code's
`max(0, billed - pending)`.

One printed claim the model states precisely because the code is
precise: a turn ends charged `max(estimate, billed)` — the billed
amount when the bill covers the estimate, the estimate itself (never
refunded) when it does not. `turn_charge` is that statement.

Probed before modelling: charged 604 over a 400 estimate settles to
604, under a 900 estimate stays 900, double settle and forgive-after-
settle are no-ops, forgive clamps at pending, and after the fix
hostile bills (NaN, -50, Infinity) leave the counters finite and
pacing alive (2026-12-25).
-/

namespace Settlement

/-! ## The pending-charge state machine -/

public structure Ledger where
  pending : Option Nat
  charged : Nat
deriving DecidableEq, Repr

public def ledgerInit : Ledger := { pending := none, charged := 0 }

/-- The invariant every operation keeps: what is pending has been charged. -/
public def Inv (s : Ledger) : Prop := s.pending.getD 0 ≤ s.charged

/-- `pace`: the estimate is charged now and held pending. -/
public def doPace (s : Ledger) (cost : Nat) : Ledger :=
  { pending := some (s.pending.getD 0 + cost), charged := s.charged + cost }

/-- `settle`: charge the rest of the bill; nothing pending, nothing charged. -/
public def doSettle (s : Ledger) (billed : Nat) : Ledger :=
  match s.pending with
  | none => s
  | some p => { pending := none, charged := s.charged + (billed - p) }

/-- `forgive`: release at most the pending charge, from both counters. -/
public def doForgive (s : Ledger) (cost : Nat) : Ledger :=
  match s.pending with
  | none => s
  | some p => { pending := some (p - min cost p), charged := s.charged - min cost p }

public theorem settle_none_eq (hc : s.pending = none) : doSettle s billed = s := by
  simp [doSettle, hc]

public theorem settle_some_eq (hp : s.pending = some p) :
    doSettle s billed = { pending := none, charged := s.charged + (billed - p) } := by
  simp [doSettle, hp]

public theorem forgive_none_eq (hc : s.pending = none) : doForgive s cost = s := by
  simp [doForgive, hc]

public theorem forgive_some_eq (hp : s.pending = some p) :
    doForgive s cost
      = { pending := some (p - min cost p), charged := s.charged - min cost p } := by
  simp [doForgive, hp]

public theorem inv_pace (hs : Inv s) : Inv (doPace s cost) := by
  unfold Inv doPace at *
  simp only [Option.getD_some]
  omega

public theorem inv_settle (hs : Inv s) : Inv (doSettle s billed) := by
  cases hp : s.pending with
  | none => rwa [settle_none_eq hp]
  | some p =>
      rw [settle_some_eq hp]
      unfold Inv
      simp

public theorem inv_forgive (hs : Inv s) : Inv (doForgive s cost) := by
  cases hp : s.pending with
  | none => rwa [forgive_none_eq hp]
  | some p =>
      rw [forgive_some_eq hp]
      unfold Inv at *
      rw [hp] at hs
      simp only [Option.getD_some] at *
      omega

/-- The turn-charge identity: pace then settle ends charged exactly
`max(estimate, billed)` above where the turn began, and closes the turn. -/
public theorem turn_charge (hc : s.pending = none) :
    (doSettle (doPace s cost) billed).charged = s.charged + max cost billed
    ∧ (doSettle (doPace s cost) billed).pending = none := by
  have h1 : (doPace s cost).pending = some cost := by
    simp [doPace, hc]
  rw [settle_some_eq h1]
  constructor
  · simp only [doPace]
    omega
  · rfl

/-- A second settle finds nothing and charges nothing. -/
public theorem settle_twice : doSettle (doSettle s billed) billed = doSettle s billed := by
  cases hp : s.pending with
  | none => rw [settle_none_eq hp, settle_none_eq hp]
  | some p =>
      rw [settle_some_eq hp]
      exact settle_none_eq rfl

/-- Forgiving the whole pending charge restores the counter exactly. -/
public theorem forgive_full (hp : s.pending = some p) :
    (doForgive s p).charged = s.charged - p ∧ (doForgive s p).pending = some 0 := by
  rw [forgive_some_eq hp]
  simp

/-- Forgive never releases more than is pending. -/
public theorem forgive_le (hp : s.pending = some p) :
    s.charged - cost ≤ (doForgive s cost).charged := by
  rw [forgive_some_eq hp]
  simp only []
  omega

/-- Under the invariant the forgiven subtraction is exact, never
truncated: the lifetime counter cannot be driven below the pending
charge it must still answer for. -/
public theorem forgive_exact (hs : Inv s) (hp : s.pending = some p) :
    (doForgive s cost).charged + min cost p = s.charged := by
  rw [forgive_some_eq hp]
  unfold Inv at hs
  rw [hp] at hs
  simp only [Option.getD_some] at hs
  simp only []
  omega

/-! ## The defer rule -/

/-- One pace decision: the larger signal, patience, and the flag. -/
public structure Decision where
  delay : Nat
  capped : Nat
  deferred : Bool
deriving DecidableEq, Repr

public def decide (uncapped patience : Nat) (defer : Bool) : Decision :=
  { delay := if defer && patience < uncapped then 0 else min patience uncapped,
    capped := min patience uncapped,
    deferred := defer && patience < uncapped }

public theorem sent_delay_le_patience : (decide uncapped patience defer).delay ≤ patience := by
  unfold decide
  split
  · exact Nat.zero_le _
  · exact min_le_left _ _

/-- A deferred send was already beyond patience — deferral removes
only sends the cap was already cutting. -/
public theorem deferred_implies_capped (h : (decide uncapped patience defer).deferred = true) :
    patience < uncapped := by
  unfold decide at h
  exact of_decide_eq_true (Bool.and_eq_true_iff.1 h).2

/-- A send that fits inside patience is never deferred, and goes out
with exactly its uncapped delay. -/
public theorem defer_preserves_fitting (h : uncapped ≤ patience) :
    (decide uncapped patience defer).deferred = false
    ∧ (decide uncapped patience defer).delay = uncapped := by
  unfold decide
  have hnot : ¬ (patience < uncapped) := Nat.not_lt.2 h
  simp [hnot, min_eq_right h]

/-- Turning deferral on never lengthens a wait. -/
public theorem defer_never_lengthens :
    (decide uncapped patience true).delay ≤ (decide uncapped patience false).delay := by
  unfold decide
  by_cases h : patience < uncapped <;> simp [h]

/-- The interactive exemption, as `pace` applies it after the drain:
an exempt send's wait is zero whatever the signals computed (the
charge still stands; only the wait is waived). -/
public def applyExempt (exempt : Bool) (delay : Nat) : Nat :=
  if exempt then 0 else delay

public theorem exempt_never_waits : applyExempt true delay = 0 := by
  simp [applyExempt]

public theorem not_exempt_keeps : applyExempt false delay = delay := by
  simp [applyExempt]

/-! ## The billed count's read order -/

/-- `billedTokensOf`: the wire total first, then the two halves (both
required), then nothing — `none` means the estimate stands. -/
public def billedOf (raw input output prompt completion : Option Nat) : Option Nat :=
  match raw with
  | some t => some t
  | none =>
    match input, output with
    | some i, some o => some (i + o)
    | _, _ =>
      match prompt, completion with
      | some p, some c => some (p + c)
      | _, _ => none

public theorem billed_raw_wins : billedOf (some t) i o p c = some t := by
  simp [billedOf]

public theorem billed_halves : billedOf none (some i) (some o) p c = some (i + o) := by
  simp [billedOf]

public theorem billed_v4 : billedOf none none none (some p) (some c) = some (p + c) := by
  simp [billedOf]

public theorem billed_none_when_incomplete :
    billedOf none (some i) none (some p) none = none := by
  simp [billedOf]

-- Counterexample checks (rung 3), the exact numbers the eval printed:
example : (doSettle (doPace ledgerInit 400) 604).charged = 604 := by decide
example : (doSettle (doPace ledgerInit 900) 604).charged = 900 := by decide
example : (decide 10000 250 true).deferred = true := by decide
example : (decide 100 250 true).delay = 100 := by decide

end Settlement
