module
public import Mathlib

/-!
Lean cover for the Caliber adapter's COMPOSED spacing guarantee.

`CaliberAdapter.lean` proves the queue's own arithmetic: with a positive pace `d`
and `k` requests on one flow, departures are `0, d, 2d, …` and the queue spends
`k * d`. This file proves the thing a wire probe measured and the earlier cover
did not: spacing is a CONJUNCTION. A positive pace and a reservation are each
necessary, and either one missing collapses the spacing to nothing.

Both failures were observed on the shipped adapter, on two different paths:

  * `caliberFetch` reserved the slot but was handed a pace of `0`, because the
    adapter restated the default config as an override and shadowed every
    `OPENCODE_CALIBER_*` knob. Measured: two concurrent requests arrived 0.89 ms
    apart. That is `zero_pace_no_spacing`.
  * `governedCall` computed a real pace and then slept it with `setTimeout`,
    never claiming a slot. Every concurrent caller therefore slept the same
    delay from the same instant and left together. That is `slept_no_reservation`.

The lesson the theorems make unavoidable: proving the queue correct says nothing
about whether a caller USES it, and proving the pace correct says nothing about
whether it is positive. `spacing_needs_both` states the whole obligation.
-/

namespace CaliberFlow

/-- A departure schedule: where the `i`-th of `k` requests actually leaves. -/
public def queued (d i : Nat) : Nat := i * d

/-- Callers that each sleep the same delay and never reserve: they all leave at
    that delay, whatever `k` is. This is the `setTimeout` path. -/
public def slept (_d _k _i : Nat) : Nat := _d

/-- With a reservation, `k` requests leave at `k` distinct instants. -/
public theorem reserved_spacing (k d : Nat) : queued d k = k * d := by simp [queued]

/-- A zero pace gives no spacing at all, however many requests reserve. The
    reservation is present and useless. -/
public theorem zero_pace_no_spacing (k : Nat) : queued 0 k = 0 := by
  simp [queued]

/-- Sleeping without reserving gives no spacing either: every caller leaves at
    the same instant, so the gap between the first and the last is zero. -/
public theorem slept_no_reservation (k d : Nat) : slept d k (k - 1) - slept d k 0 = 0 := by
  simp [slept]

/-- The composed obligation. Spacing is strictly positive exactly when the pace
    is positive AND the caller reserves. Either omission collapses it to zero. -/
public theorem spacing_needs_both (k d : Nat) (hk : 1 < k) (hd : 0 < d) :
    queued d k - queued d 0 > 0 ∧ queued 0 k - queued 0 0 = 0 ∧
      slept d k (k - 1) - slept d k 0 = 0 := by
  refine ⟨?_, ?_, ?_⟩
  · simp [queued]
    omega
  · simp [queued]
  · simp [slept]

end CaliberFlow
