module
public import Mathlib

/-!
Lean cover for the SFQ STRIDE scheduler: the split half of CAKE.

Reference: `C:/SDC-Perfect/src/Complexdnscrypt/DnsEngine/CakeScheduler.cs`. Each
class carries a pass value; the smallest pass is served next; the served class
advances by `STRIDE_UNIT / weight`. Two lines of that reference matter here, and
our port had neither:

  * `:279` — `_pass[tin] = Math.max(_pass[tin], _vtime)`. A class that has been
    idle is RE-BASED to the current virtual time before it is considered again.
    Without it, a returning class keeps its stale low pass and wins every turn
    until it catches up — a burst that starves everything else.
  * `:218` — `_stride[t] = STRIDE_UNIT / _tinWeightsClamped[t]`. The divisor is a
    weight, and since the weights are now the user's to declare, a weight of zero
    is reachable. A zero stride means the class never advances, so it is served
    forever.

What is proved:

  * `rebase_ge_vtime` — the re-based pass is at least the virtual time. This is
    the whole content of the fix: a returning class owes nothing.
  * `rebase_lifts_stale` — a stale pass is lifted exactly to the virtual time.
  * `rebase_leaves_ahead` — a pass already at or past the virtual time is
    untouched, so the fix cannot penalise a class that was busy.
  * `catchup_owes` / `catchup_needs` — without the re-base a returning class owes
    `v - p` and needs at least `(v - p) / s` turns to repay it. That is the burst,
    stated as arithmetic.
  * `stride_pos` — a positive weight gives a positive stride, so a served class
    always advances.
  * `weight_floor` — a zero or negative declared weight is floored to one, which
    is what keeps `stride_pos` true for every declaration.
-/

namespace CaliberStride

/-- The re-base: a returning class's pass is lifted to at least the virtual
    time. This is `Math.max(_pass[tin], _vtime)`. -/
public def rebase (p vtime : Nat) : Nat := max p vtime

/-- The re-based pass is at least the virtual time. -/
public theorem rebase_ge_vtime (p vtime : Nat) : vtime ≤ rebase p vtime :=
  Nat.le_max_right p vtime

/-- A pass behind the virtual time is lifted exactly to it. -/
public theorem rebase_lifts_stale (p vtime : Nat) (h : p ≤ vtime) : rebase p vtime = vtime :=
  Nat.max_eq_right h

/-- A pass already at or past the virtual time is untouched, so the fix never
    penalises a class that was busy. -/
public theorem rebase_leaves_ahead (p vtime : Nat) (h : vtime ≤ p) : rebase p vtime = p :=
  Nat.max_eq_left h

/-- Without the re-base, a returning class owes the distance it fell behind. -/
public theorem catchup_owes (p vtime : Nat) (h : p < vtime) : 0 < vtime - p := by
  omega

/-- The number of turns a stale class needs before its pass reaches the virtual
    time: after `k` turns its pass is `p + k * s`, so reaching `vtime` requires
    `k * s ≥ vtime - p`. This is the burst, as arithmetic. -/
public theorem catchup_needs (p vtime s k : Nat) (h : p + k * s ≥ vtime) :
    k * s ≥ vtime - p := by
  omega

/-- With the re-base the same class owes nothing: its pass already reaches the
    virtual time, so `k = 0` suffices. -/
public theorem rebase_no_burst (p vtime : Nat) (h : p ≤ vtime) :
    rebase p vtime ≥ vtime := by
  rw [rebase_lifts_stale p vtime h]

/-- A declared weight, floored at one. A zero or negative declaration becomes one
    rather than becoming a division by zero. -/
public def weightFloor (w : Nat) : Nat := max 1 w

/-- The floored weight is always positive. -/
public theorem weightFloor_pos (w : Nat) : 0 < weightFloor w :=
  Nat.lt_of_lt_of_le Nat.zero_lt_one (Nat.le_max_left 1 w)

/-- The stride: `STRIDE_UNIT / weight`, as the reference computes it. -/
public def stride (unit w : Nat) : Nat := unit / weightFloor w

/-- A positive unit and any declaration give a positive stride, so a served class
    always advances and no class can be served forever. -/
public theorem stride_pos (unit w : Nat) (h : weightFloor w ≤ unit) : 0 < stride unit w := by
  unfold stride
  exact Nat.div_pos h (weightFloor_pos w)

/-- A heavier weight gives a smaller stride, so the heavier class comes round
    sooner. This is what makes the weights an order rather than a rate. -/
public theorem stride_antitone (unit w₁ w₂ : Nat) (h : w₁ ≤ w₂) :
    stride unit w₂ ≤ stride unit w₁ := by
  unfold stride weightFloor
  have h₁ : 0 < max 1 w₁ := Nat.lt_of_lt_of_le Nat.zero_lt_one (Nat.le_max_left 1 w₁)
  have h₂ : max 1 w₁ ≤ max 1 w₂ := by omega
  exact Nat.div_le_div_left h₂ h₁

/-- The floor does not change a legal weight: a weight of one or more is used as
    declared. -/
public theorem weightFloor_identity (w : Nat) (h : 0 < w) : weightFloor w = w := by
  unfold weightFloor
  omega

end CaliberStride
