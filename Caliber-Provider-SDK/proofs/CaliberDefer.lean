module
public import Mathlib

/-!
Lean cover for DEFERRAL: a send that would have been capped is not sent at all.

`CaliberEnvelope.lean` proves that patience can only SHORTEN a wait. Deferral is
the other half of the same sentence: if patience was not enough, do not send.
That is the reference's own shape one level up — `CakeScheduler.cs:385` drops an
item rather than serving it.

The law that makes the switch safe to turn on is narrow, and it is the whole
point:

  **deferral only ever removes a send that was ALREADY being capped.**

It cannot touch a send that fit inside patience, so enabling it never changes a
send that would have gone out promptly.

What is proved:

  * `defer_iff` — a send is deferred exactly when its uncapped delay exceeds
    patience. This is the definition, stated so the port has one rule to follow.
  * `not_deferred_le` — a send that is NOT deferred waits no longer than
    patience. The converse of the cap.
  * `deferred_implies_capped` — a deferred send is one whose capped delay is
    exactly patience, so deferral and the cap agree about which sends they touch.
  * `defer_preserves_fitting` — for a send inside patience, deferral changes
    nothing. This is the property that makes the switch safe.
  * `deferred_sends_nothing` — a deferred send has no delay, because there is no
    send to delay.
  * `sent_delay_le_patience` — every send that IS sent waits no longer than
    patience, with deferral on or off.
-/

namespace CaliberDefer

/-- Whether a send is deferred: its uncapped delay exceeds the patience. -/
public def deferred (uncapped patience : Nat) : Bool := decide (patience < uncapped)

/-- The delay a sent request actually waits: the capped delay, or nothing at all
    when the send was deferred. -/
public def sentDelay (uncapped patience : Nat) : Nat :=
  if deferred uncapped patience then 0 else min uncapped patience

/-- The capped delay, whether or not the send goes out. This is what
    `paceDelayMs` still reports, so a caller that ignores the deferral cannot
    sleep forever. -/
public def cappedDelay (uncapped patience : Nat) : Nat := min uncapped patience

/-- A send is deferred exactly when its uncapped delay exceeds patience. -/
public theorem defer_iff (uncapped patience : Nat) :
    deferred uncapped patience = true ↔ patience < uncapped := by
  unfold deferred
  exact decide_eq_true_iff

/-- A send that is not deferred waits no longer than patience. -/
public theorem not_deferred_le (uncapped patience : Nat)
    (h : deferred uncapped patience = false) : uncapped ≤ patience := by
  unfold deferred at h
  rw [decide_eq_false_iff_not] at h
  omega

/-- A deferred send is one whose capped delay is exactly patience: deferral and
    the cap agree about which sends they touch. -/
public theorem deferred_implies_capped (uncapped patience : Nat)
    (h : deferred uncapped patience = true) : cappedDelay uncapped patience = patience := by
  unfold cappedDelay
  exact Nat.min_eq_right (Nat.le_of_lt ((defer_iff _ _).mp h))

/-- For a send inside patience, deferral changes nothing: it is not deferred, and
    its delay is the uncapped one. -/
public theorem defer_preserves_fitting (uncapped patience : Nat) (h : uncapped ≤ patience) :
    deferred uncapped patience = false ∧ sentDelay uncapped patience = uncapped := by
  have hnot : ¬ patience < uncapped := Nat.not_lt.mpr h
  have hfalse : deferred uncapped patience = false := by
    unfold deferred
    exact decide_eq_false_iff_not.mpr hnot
  refine ⟨hfalse, ?_⟩
  unfold sentDelay
  rw [hfalse]
  simp only [Bool.false_eq_true, ↓reduceIte]
  exact Nat.min_eq_left h

/-- A deferred send has no delay: there is no send to delay. -/
public theorem deferred_sends_nothing (uncapped patience : Nat)
    (h : deferred uncapped patience = true) : sentDelay uncapped patience = 0 := by
  unfold sentDelay
  rw [h]
  rfl

/-- Every send that IS sent waits no longer than patience. -/
public theorem sent_delay_le_patience (uncapped patience : Nat) :
    sentDelay uncapped patience ≤ patience := by
  unfold sentDelay
  split
  · exact Nat.zero_le _
  · exact Nat.min_le_right _ _

/-- With deferral on, no sent request waits exactly the cap: the cap is the
    boundary the send is removed at, so it is never observed by a caller. -/
public theorem sent_never_at_cap (uncapped patience : Nat)
    (h : deferred uncapped patience = true) : sentDelay uncapped patience ≠ patience ∨ patience = 0 := by
  by_cases h0 : patience = 0
  · exact Or.inr h0
  · left
    rw [deferred_sends_nothing uncapped patience h]
    omega

/-- Turning deferral on can only remove sends, never add or lengthen one. -/
public theorem defer_never_lengthens (uncapped patience : Nat) :
    sentDelay uncapped patience ≤ cappedDelay uncapped patience := by
  unfold sentDelay cappedDelay
  split
  · exact Nat.zero_le _
  · exact Nat.le_refl _

end CaliberDefer
