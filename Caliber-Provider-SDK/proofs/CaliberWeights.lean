module
public import Mathlib
public import CaliberGovernor
public import CaliberActuator

/-!
Lean cover for DECLARED CLASS WEIGHTS: the user's own weights for their own
traffic classes, replacing the frozen 100 / 50 / 12.

`CaliberGovernor.lean` proves the partition for any weight list whose sum is the
divisor. That law survives here unchanged — it is reused by instantiation, not
re-proved. What this file adds is the thing a frozen constant made unreachable:

  **a zero total.**

With the weights frozen, every flow contributed at least 12, so the divisor in
`fairShare` was never zero. The moment a user may declare the weights, every
class can be declared zero, and then the share is computed by dividing by zero.

A MODELLING NOTE, stated because it is the whole point of this file: Lean's
`Nat` division by zero is `0` by definition, while JavaScript's `0 / 0` is `NaN`
and `x / 0` is `Infinity`. So `zero_total_no_share` is FREE in Lean and does NOT
transfer to the port by itself. The guard is written into the model explicitly —
`shareOf` tests the divisor — so that the theorem is a statement about the shape
the port must have, not about Lean's convenience. The port-back adds the guard
because JavaScript disagrees with Lean at zero, and the test that pins it is
`caliber-weights.test.ts`.

Two further properties are stated: a declared weight below zero is clamped to
zero rather than becoming a negative budget, and clamping cannot break the
partition because a clamped weight is still a natural number.
-/

namespace CaliberWeights

open CaliberGovernor (share_sum_le_pool)

/-- A declared weight, clamped: a negative declaration is a zero declaration,
    never a negative budget. `Int.toNat` is the clamp. -/
public def clamp (w : Int) : Nat := w.toNat

/-- The clamped weight is never negative — it is a `Nat`. -/
public theorem clamp_nonneg (w : Int) : 0 ≤ clamp w := Nat.zero_le _

/-- A negative declaration clamps to zero. -/
public theorem clamp_negative (w : Int) (h : w < 0) : clamp w = 0 := by
  simp [clamp, Int.toNat_of_nonpos (Int.le_of_lt h)]

/-- The share of a pool, with the zero divisor guarded.

    This is `fairShare` in `src/caliber/cake.ts`: the pool times the weight,
    divided by the total weight, with a zero total answering zero rather than
    being divided by. -/
public def shareOf (pool w total : Nat) : Nat := if total = 0 then 0 else pool * w / total

/-- A zero total yields a zero share. This is the theorem the port must satisfy,
    and JavaScript does not satisfy it without the guard. -/
public theorem zero_total_no_share (pool w : Nat) : shareOf pool w 0 = 0 := by
  simp [shareOf]

/-- With a positive total the guard never fires, so the guarded share is exactly
    the partition law's share. -/
public theorem shareOf_eq_share (pool w total : Nat) (h : 0 < total) :
    shareOf pool w total = CaliberGovernor.share pool w total := by
  unfold shareOf CaliberGovernor.share
  simp [Nat.ne_of_gt h]

/-- The partition law, inherited: for any declared weights summing to the total,
    the shares still never exceed the pool. -/
public theorem declared_shares_le_pool (pool total : Nat) (htotal : 0 < total)
    (ws : List Nat) (h : ws.sum = total) :
    (ws.map (fun w => shareOf pool w total)).sum ≤ pool := by
  have hsame : ws.map (fun w => shareOf pool w total) =
      ws.map (fun w => CaliberGovernor.share pool w total) := by
    apply List.map_congr_left
    intro w _
    exact shareOf_eq_share pool w total htotal
  rw [hsame]
  exact CaliberGovernor.share_sum_le_pool pool total htotal ws h

/-- Every declared weight zero means the total is zero, so every share is zero:
    bounded and dead, never undefined. -/
public theorem all_zero_shares_zero (pool : Nat) (n : Nat) :
    (List.replicate n (shareOf pool 0 0)).sum = 0 := by
  simp [zero_total_no_share]

/-- A share is bounded by the pool whenever the weight is bounded by the total. -/
public theorem shareOf_le_pool (pool w total : Nat) (htotal : 0 < total) (h : w ≤ total) :
    shareOf pool w total ≤ pool := by
  rw [shareOf_eq_share pool w total htotal]
  unfold CaliberGovernor.share
  calc pool * w / total ≤ pool * total / total := Nat.div_le_div_right (Nat.mul_le_mul_left pool h)
    _ = pool := Nat.mul_div_cancel pool htotal

end CaliberWeights
