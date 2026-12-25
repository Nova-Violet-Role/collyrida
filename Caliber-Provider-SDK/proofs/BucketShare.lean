module
public import Mathlib

-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/-!
# Fair shares and the token bucket (new formalisation, fragment 2)

Modelled from `src/caliber/cake.ts` (`weightOf`, `depthOf`, `shareOf`,
`servedFlows`, `fairShare`) and `src/caliber/governor.ts` (`drain`),
read whole on 2026-12-25. Written from the TypeScript, not from the
previous Lean cover.

## Scope

In: the share arithmetic (one share, and the sum over all served flows),
the weight and depth clamps as they reach that arithmetic, the served
count bound, and the bucket step — refill capped at the burst, charge
floored at what the hard pace cap can repay, and the deficit delay that
floor implies.
Out: stride scheduling, settlement and forgive (later fragments), and
the oldest-first ordering of `servedFlows` (only its count is modelled).

Assumptions, stated:
* Weights reach the share arithmetic as natural numbers. The code clamps
  a declared weight with `max(0, trunc(raw))` and answers 0 for a
  non-finite declaration; `weightClamp` models the clamp for integer
  declarations, and the non-finite case is the same 0.
* Lean's natural division by zero is 0, which is exactly the guard the
  code writes in `shareOf` ("Lean answers zero by definition;
  JavaScript does not, so the guard is written here").
* Bucket balances are floats in the code; they are rationals here. The
  refill amount `elapsed * rate` is abstracted to a non-negative `r`,
  and `rate` to a positive rational (its positivity is the code's
  `max(1, rateFor …) / 60_000`, `effRate_pos` below); every conclusion
  the code prints from `drain` uses only the order properties kept.

Probed before modelling: 300 seeded `fairShare` configurations held
sum-of-shares ≤ pool, every share in range, served ≤ depth per class;
2 000 seeded `Governor.pace` calls never reported a delay above
10 000 ms and reached the cap exactly (2026-12-25).
-/

namespace BucketShare

/-! ## The clamps -/

/-- `Math.max(0, Math.trunc(raw))` for an integer declaration. -/
public def weightClamp (raw : Int) : Nat := Int.toNat (max raw 0)

public theorem weightClamp_nonpos (h : raw ≤ 0) : weightClamp raw = 0 := by
  unfold weightClamp
  rw [max_eq_right h]
  rfl

public theorem weightClamp_int (raw : Int) :
    (weightClamp raw : Int) = max raw 0 :=
  Int.toNat_of_nonneg (le_max_right _ _)

/-! ## Shares -/

/-- `shareOf`: one flow's share of a pool. Division by zero is zero. -/
public def shareOf (pool w total : Nat) : Nat := pool * w / total

public theorem shareOf_zero_total : shareOf pool w 0 = 0 := by
  unfold shareOf
  exact Nat.div_zero _

public theorem shareOf_le_pool (hw : w ≤ total) : shareOf pool w total ≤ pool := by
  unfold shareOf
  rcases Nat.eq_zero_or_pos total with h | h
  · simp [h]
  · exact Nat.div_le_of_le_mul (by
      calc pool * w ≤ pool * total := Nat.mul_le_mul_left _ hw
      _ = total * pool := by ring)

/-- The weighted sum behind the fair-share bound: charging each share
back at the total never exceeds charging the pool at the summed weights. -/
public theorem sum_share_mul_le (ws : List Nat) (T : Nat) :
    (ws.map (fun w => pool * w / T)).sum * T ≤ pool * ws.sum := by
  induction ws with
  | nil => simp
  | cons w ws ih =>
      simp only [List.map_cons, List.sum_cons, Nat.add_mul, Nat.mul_add]
      exact Nat.add_le_add (Nat.div_mul_le_self _ _) ih

/-- The headline: served shares of a pool never admit more than the pool. -/
public theorem shares_sum_le_pool (ws : List Nat) :
    (ws.map (fun w => shareOf pool w ws.sum)).sum ≤ pool := by
  rcases Nat.eq_zero_or_pos ws.sum with h | h
  · have : ∀ w : Nat, shareOf pool w ws.sum = 0 := fun w => by
      rw [h]; exact shareOf_zero_total
    simp [this]
  · have key := sum_share_mul_le (pool := pool) ws ws.sum
    have key' : (ws.map (fun w => shareOf pool w ws.sum)).sum * ws.sum
        ≤ pool * ws.sum := key
    exact Nat.le_of_mul_le_mul_right key' h

/-- The served count bound: a class serves at most its depth of flows. -/
public theorem served_le_depth (l : List α) (d : Nat) : (l.take d).length ≤ d := by
  rw [List.length_take]
  exact Nat.min_le_left _ _

/-! ## The bucket step -/

/-- `drain`'s rate floor: `max(1, rateFor …) / 60_000` tokens per ms. -/
public def effRate (n : Nat) : ℚ := (max 1 n : ℚ) / 60000

public theorem effRate_pos (n : Nat) : 0 < effRate n := by
  unfold effRate
  positivity

/-- Refill: `min(burst, tokens + elapsed * rate)`. -/
public def refill (burst t r : ℚ) : ℚ := min burst (t + r)

/-- Charge: `max(-MAX_PACE_MS * rate, tokens - cost)`, MAX_PACE_MS = 10 000. -/
public def charge (rate t c : ℚ) : ℚ := max (-10000 * rate) (t - c)

/-- The deficit delay `drain` returns: `floor(-tokens / rate)` below zero. -/
public def deficit (rate t : ℚ) : Nat := if t < 0 then ⌊-t / rate⌋₊ else 0

public theorem refill_le_burst : refill burst t r ≤ burst :=
  min_le_left _ _

public theorem charge_ge_floor : -10000 * rate ≤ charge rate t c :=
  le_max_left _ _

public theorem charge_le_burst (hb : 0 ≤ burst) (hr : 0 < rate) (hc : 0 ≤ c)
    (ht : t ≤ burst) : charge rate t c ≤ burst := by
  unfold charge
  apply max_le
  · have : (-10000 : ℚ) * rate ≤ 0 := by nlinarith
    linarith
  · linarith

/-- The debt floor is exactly what the pace cap can repay: the deficit
delay never exceeds MAX_PACE_MS. -/
public theorem deficit_le_cap (hr : 0 < rate) (ht : -10000 * rate ≤ t) :
    deficit rate t ≤ 10000 := by
  unfold deficit
  by_cases h : t < 0
  · rw [if_pos h]
    have hdiv : -t / rate ≤ 10000 := by
      rw [div_le_iff₀ hr]
      have h1 : -t ≤ 10000 * rate := by linarith [ht]
      calc -t ≤ 10000 * rate := h1
      _ = 10000 * rate := rfl
    exact Nat.floor_le_of_le hdiv
  · rw [if_neg h]
    exact Nat.zero_le _

/-- One whole drain: refill then charge keeps the balance inside
`[-10000 * rate, burst]`, and the delay it reports is at most the cap. -/
public theorem drain_bounds (hb : 0 ≤ burst) (hr : 0 < rate) (hc : 0 ≤ c) :
    -10000 * rate ≤ charge rate (refill burst t r) c
    ∧ charge rate (refill burst t r) c ≤ burst
    ∧ deficit rate (charge rate (refill burst t r) c) ≤ 10000 :=
  ⟨charge_ge_floor,
   charge_le_burst hb hr hc refill_le_burst,
   deficit_le_cap hr charge_ge_floor⟩

-- Counterexample sweeps over concrete cases (rung 3):
example : (shareOf 60000 100 (100 + 50 + 12))
    + (shareOf 60000 50 (100 + 50 + 12))
    + (shareOf 60000 12 (100 + 50 + 12)) ≤ 60000 := by decide
example : deficit (1 / 60000 : ℚ) (-10000 * (1 / 60000 : ℚ)) ≤ 10000 :=
  deficit_le_cap (by norm_num) (le_refl _)

end BucketShare
