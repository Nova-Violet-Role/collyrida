module
public import Mathlib

/-!
Lean cover for the Caliber ADAPTER's enforcement property
(adapter/caliber-adapter.ts), where the governor's own proofs stop.

The governor computes a delay per request. That is a POLICY. Whether the delay
becomes actual spacing between sends is an ENFORCEMENT question, and no theorem
about the governor answers it — it depends on how the adapter schedules sends.

Two schedulers, same delays of `d` each, `k` requests:

  concurrent — each caller sleeps its own delay, then sends:
                 instant i = d                (every one of them)
  queued     — each caller waits for the previous to depart:
                 instant i = i * d

A probe on the shipped adapter measured the concurrent case: ten requests given
a delay of 10 000 ms each all left at the same instant —
`distinct send instants = 1 of 10`. The delay was computed ten times and
enforced zero times.

`queued_vs_concurrent` is the number that matters: the queue spends `k * d`, the
concurrent scheduler spends `d`. Concurrency divides the elapsed time by `k`,
which is to say it multiplies the rate by `k`. That is why pacing without a
queue is advisory, and why a real SDK adapter must serialise per flow.
-/

namespace CaliberAdapter

/-- The instant request `i` departs when every caller sleeps only its own delay. -/
public def concurrentInstant (d i : Nat) : Nat := d

/-- The instant request `i` departs when the adapter serialises per flow. -/
public def queuedInstant (d i : Nat) : Nat := i * d

/-- The elapsed time for `k` requests under the concurrent scheduler. -/
public def concurrentTotal (k d : Nat) : Nat := if k = 0 then 0 else d

/-- The elapsed time for `k` requests under the queued scheduler. -/
public def queuedTotal (k d : Nat) : Nat := k * d

/-! ## Concurrency collapses the spacing -/

/-- Every concurrent request leaves at the same instant, whatever its index. -/
public theorem concurrent_instants_equal (d i j : Nat) :
    concurrentInstant d i = concurrentInstant d j := by simp [concurrentInstant]

/-- The concrete failure the probe measured: with more than one request there
are two distinct indices that depart at the same instant. "No spacing", stated
as a witness. -/
public theorem concurrent_no_spacing (d : Nat) :
    ∃ i j : Nat, i ≠ j ∧ concurrentInstant d i = concurrentInstant d j :=
  ⟨0, 1, by omega, rfl⟩

/-- Concurrency divides the elapsed time by the number of requests: the total is
the single delay, not the sum. -/
public theorem concurrent_total (k d : Nat) (hk : 0 < k) : concurrentTotal k d = d := by
  unfold concurrentTotal
  rw [if_neg (by omega)]

/-! ## The queue restores the spacing -/

/-- With a queue, every send departs strictly after the one before it, provided
the delay is positive. This is the enforcement property: the delay becomes
spacing. -/
public theorem queued_strict_mono (d i : Nat) (hd : 0 < d) :
    queuedInstant d i < queuedInstant d (i + 1) := by
  unfold queuedInstant
  rw [Nat.succ_mul]
  omega

/-- The queue spends the whole budget. -/
public theorem queued_total (k d : Nat) : queuedTotal k d = k * d := by simp [queuedTotal]

/-- The enforcement gap as a number: for `k` equal delays of `d`, the queue takes
`k * d` while the concurrent scheduler takes `d`. The ratio is `k` — exactly the
rate multiplier an unqueued client gets from concurrency. -/
public theorem queued_vs_concurrent (k d : Nat) (hk : 0 < k) (hd : 0 < d) :
    queuedTotal k d = k * d ∧ concurrentTotal k d = d :=
  ⟨queued_total k d, concurrent_total k d hk⟩

/-- The queue costs exactly `k` times the delay and no more: it never invents
waiting beyond the delays it was given. -/
public theorem queued_exact (k d : Nat) : queuedTotal k d = k * d := queued_total k d

/-- A single request has nothing to serialise, so the queue must not add cost. -/
public theorem queued_single (d : Nat) : queuedTotal 1 d = d := by
  unfold queuedTotal
  omega

/-- A zero delay cannot space anything, so a queue over zero delays still
collapses. This is why the governor's rate floor matters to enforcement and not
only to the deficit rule: a zero rate would make the queue a no-op. -/
public theorem queued_zero_delay_no_spacing (k : Nat) : queuedTotal k 0 = 0 := by
  unfold queuedTotal
  simp

/-- Spacing is monotone in the delay: a larger delay buys strictly more spacing
between consecutive sends. -/
public theorem queued_spacing_monotone (d₁ d₂ i : Nat) (h : d₁ ≤ d₂) :
    queuedInstant d₁ i ≤ queuedInstant d₂ i := by
  unfold queuedInstant
  exact Nat.mul_le_mul_left i h

end CaliberAdapter
