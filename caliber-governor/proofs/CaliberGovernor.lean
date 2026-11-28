module
public import Mathlib

/-!
Lean cover for the Caliber governor's COMPOSED state machine
(packages/llm/src/caliber/governor.ts), where the first pass only covered
isolated functions.

`CaliberActuator.lean` proves the pieces (`rateFor`, `shed`, `fairShare` one
flow at a time). This file proves the invariants that only exist in the
composition: the token bucket's recurrence, the fair-share PARTITION, and the
relation between the debt bound and the pace cap.

The bucket (governor.ts:126-133) does, per send:

  tokens ← min(burst, tokens + elapsed·rate)     -- refill, capped at burst
  tokens ← tokens − cost                          -- charge, may go negative
  deficit ← floor(−tokens / rate)                 -- how long to wait
  delay   ← min(MAX_PACE_MS, max(codel, deficit))

`tokens` is allowed to go negative on purpose: that negative balance IS the
backpressure. What is NOT safe is letting it go arbitrarily negative, because a
debt the rate can never repay keeps every later request at the cap forever. The
probe measured exactly that: a 20-request burst at a low share never recovered
in 1000 simulated minutes. `debtFloor` is the repair — the debt is floored at
what the cap can repay — and `deficit_le_cap` then follows from the state rather
than from the `min()` in the return path.

`import Mathlib.Tactic` rather than `import Mathlib`: the proofs need `omega`,
`simp` and integer casts, nothing from the analysis or geometry trees, and the
wholesale import was heavy enough to fail on artifact reads.
-/

namespace CaliberGovernor

/-- The pace ceiling in milliseconds (governor.ts: `MAX_PACE_MS`). -/
public def MAX_PACE_MS : Nat := 10000

/-! ## The bucket -/

/-- Refill, capped at the burst allowance. -/
public def refill (tokens : Int) (elapsed rate burst : Nat) : Int :=
  min (burst : Int) (tokens + (elapsed * rate : Nat))

/-- Charge a request's cost. -/
public def charge (tokens : Int) (cost : Nat) : Int := tokens - (cost : Int)

/-- The debt floor: the most negative balance the cap can repay. -/
public def debtFloor (rate : Nat) : Int := -((MAX_PACE_MS * rate : Nat) : Int)

/-- Refill then floor. This is the state transition the governor should run. -/
public def settle (tokens : Int) (elapsed rate burst cost : Nat) : Int :=
  max (debtFloor rate) (charge (refill tokens elapsed rate burst) cost)

/-- The bucket never holds more than its burst allowance. -/
public theorem bucket_le_burst (tokens : Int) (elapsed rate burst cost : Nat) :
    refill tokens elapsed rate burst ≤ (burst : Int) :=
  min_le_left _ _

/-- After a charge the balance only falls, never rises. -/
public theorem charge_le (tokens : Int) (cost : Nat) : charge tokens cost ≤ tokens := by
  unfold charge
  omega

/-- With no elapsed time the refill only caps, never adds. -/
public theorem refill_zero_elapsed (tokens : Int) (rate burst : Nat) (h : tokens ≤ (burst : Int)) :
    refill tokens 0 rate burst = tokens := by
  unfold refill
  simp only [Nat.zero_mul, Nat.cast_zero, Int.add_zero]
  exact min_eq_right h

/-! ## The floor and the cap agree

The whole point of the floor: once the balance is bounded below, the deficit the
governor derives from it can never exceed the cap, so the `min()` in the return
path stops being load-bearing. -/

/-- The deficit the governor derives from a balance (governor.ts:131), as the
natural-number division of the debt by the rate. -/
public def deficitOf (tokens : Int) (rate : Nat) : Nat :=
  if rate = 0 then 0 else Int.toNat (-tokens) / rate

/-- A zero rate reports no deficit — the pass-one hole, kept here so the fix is
visibly about the rate and not about this rule. -/
public theorem deficitOf_zero_rate (tokens : Int) : deficitOf tokens 0 = 0 := by
  unfold deficitOf
  simp

/-- With a positive rate and the balance at or above the floor, the deficit is
at most the cap. This is the theorem that makes the floor worth having. -/
public theorem deficit_le_cap (tokens : Int) (rate : Nat) (hrate : 0 < rate)
    (hfloor : debtFloor rate ≤ tokens) : deficitOf tokens rate ≤ MAX_PACE_MS := by
  unfold deficitOf debtFloor at *
  rw [if_neg (by omega : ¬ rate = 0)]
  have hd : -tokens ≤ ((MAX_PACE_MS * rate : Nat) : Int) := by omega
  have hcast : Int.toNat (-tokens) ≤ MAX_PACE_MS * rate := by
    have h := Int.toNat_le_toNat hd
    rwa [Int.toNat_natCast] at h
  calc Int.toNat (-tokens) / rate ≤ (MAX_PACE_MS * rate) / rate := Nat.div_le_div_right hcast
    _ = MAX_PACE_MS := Nat.mul_div_cancel _ hrate

/-- The transition keeps the balance at or above the floor, so the invariant is
preserved by every send. -/
public theorem settle_ge_floor (tokens : Int) (elapsed rate burst cost : Nat) :
    debtFloor rate ≤ settle tokens elapsed rate burst cost :=
  le_max_left _ _

/-- A floored balance is exactly what the deficit rule needs. -/
public theorem settle_deficit_le_cap (tokens : Int) (elapsed rate burst cost : Nat) (hrate : 0 < rate) :
    deficitOf (settle tokens elapsed rate burst cost) rate ≤ MAX_PACE_MS :=
  deficit_le_cap _ _ hrate (settle_ge_floor _ _ _ _ _)

/-- Recovery is bounded: the deepest allowed debt is repaid by exactly the cap's
worth of refill time, so a quiet flow always clears. -/
public theorem recovery_bounded (rate : Nat) (hrate : 0 < rate) :
    refill (debtFloor rate) MAX_PACE_MS rate (MAX_PACE_MS * rate) = 0 := by
  unfold refill debtFloor
  have hsum : (-((MAX_PACE_MS * rate : Nat) : Int)) + ((MAX_PACE_MS * rate : Nat) : Int) = 0 :=
    neg_add_cancel _
  rw [hsum]
  exact min_eq_right (Int.natCast_nonneg _)

/-! ## The fair-share partition

`CaliberActuator.fairShare_le_pool` proves ONE flow never takes more than the
pool. The claim that concurrent flows SPLIT the rate rather than multiply it is a
different theorem: the shares must sum to at most the pool. -/

/-- Each flow's share. -/
public def share (pool weight total : Nat) : Nat := pool * weight / total

/-- Integer division distributes over addition from below. -/
public theorem div_add_div_le (a b d : Nat) (hd : 0 < d) : a / d + b / d ≤ (a + b) / d := by
  have h : (a / d + b / d) * d ≤ a + b := by
    rw [Nat.add_mul]
    exact Nat.add_le_add (Nat.div_mul_le_self a d) (Nat.div_mul_le_self b d)
  calc a / d + b / d = (a / d + b / d) * d / d := (Nat.mul_div_cancel _ hd).symm
    _ ≤ (a + b) / d := Nat.div_le_div_right h

/-- Generalized partition bound: the shares of a list sum to at most the pool
scaled by that list's own weight, over the total. -/
public theorem sum_share_le_div (pool total : Nat) (htotal : 0 < total) :
    ∀ ws : List Nat,
      (ws.map (fun w => share pool w total)).sum ≤ (pool * ws.sum) / total := by
  intro ws
  induction ws with
  | nil => simp [share]
  | cons w rest ih =>
    have hstep : ((w :: rest).map (fun x => share pool x total)).sum
        = share pool w total + (rest.map (fun x => share pool x total)).sum := rfl
    rw [hstep, List.sum_cons, Nat.mul_add]
    calc share pool w total + (rest.map (fun x => share pool x total)).sum
        ≤ share pool w total + (pool * rest.sum) / total := Nat.add_le_add_left ih _
      _ ≤ (pool * w + pool * rest.sum) / total := by
          unfold share
          exact div_add_div_le _ _ _ htotal

/-- The partition law: when the weights sum to the total, the shares sum to at
most the pool. Concurrency divides the rate, it never multiplies it. -/
public theorem share_sum_le_pool (pool total : Nat) (htotal : 0 < total) (ws : List Nat)
    (h : ws.sum = total) :
    (ws.map (fun w => share pool w total)).sum ≤ pool := by
  have hle := sum_share_le_div pool total htotal ws
  rw [h, Nat.mul_div_cancel _ htotal] at hle
  exact hle

/-! ## The composed delay

The delay is the larger of the CoDel signal and the bucket deficit, capped. The
cap is the only thing that bounds it, so the cap must be the last operation. -/

/-- The composed pace delay. -/
public def paceDelay (codel deficit : Nat) : Nat := min MAX_PACE_MS (max codel deficit)

/-- The delay never exceeds the cap, whatever its parts say. -/
public theorem paceDelay_le_cap (codel deficit : Nat) : paceDelay codel deficit ≤ MAX_PACE_MS :=
  Nat.min_le_left _ _

/-- Neither signal is ever silently dropped: the delay is at least each part,
up to the cap. -/
public theorem paceDelay_ge_left (codel deficit : Nat) (h : codel ≤ MAX_PACE_MS) :
    codel ≤ paceDelay codel deficit :=
  le_min h (le_max_left _ _)

/-- The same for the bucket deficit. -/
public theorem paceDelay_ge_right (codel deficit : Nat) (h : deficit ≤ MAX_PACE_MS) :
    deficit ≤ paceDelay codel deficit :=
  le_min h (le_max_right _ _)

/-- Nothing to wait for paces nothing. -/
public theorem paceDelay_zero (codel deficit : Nat) (h1 : codel = 0) (h2 : deficit = 0) :
    paceDelay codel deficit = 0 := by
  unfold paceDelay
  rw [h1, h2, Nat.max_zero]
  exact Nat.min_eq_right (Nat.zero_le MAX_PACE_MS)

end CaliberGovernor
