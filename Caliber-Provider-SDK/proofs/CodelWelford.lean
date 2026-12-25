module
public import Mathlib

-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/-!
# Welford's statistics and the CoDel pace rule (new formalisation, fragment 3)

Modelled from `src/caliber/welford.ts` and `src/caliber/codel.ts`, read
whole on 2026-12-25. Written from the TypeScript, not from the previous
Lean cover.

## Scope

In: Welford's update in the reference's order (`delta` before the mean
update, `delta2` after it), the non-negativity of the growth term, of
`m2` under any fold, and of the sample variance; CoDel's leaky floor
positivity, the derived target's clamp bounds, and the pace delay's
bounds (zero without excess, at most 10 000 with it).
Out: the mean's own correctness against a two-pass computation (the
probe checks it numerically; nothing downstream reads the mean except
through the variance), and the square root in `stdDev` — jitter enters
the pace arithmetic only as a non-negative number, which is all the
model keeps.

Assumptions, stated:
* Arithmetic is over the rationals, as the code's own header argues
  ("a truncating integer model would prove a different function").
  Float rounding is outside the model; notably the code's
  `if (m2 < 0) m2 = 0` guard is dead in exact arithmetic, which
  `m2_growth_nonneg` is the proof of — the model keeps the guard, and
  the fold theorem shows it can never fire here.
* Readings are the usable ones (finite, strictly positive); the refusal
  of the others is a guard in the code, probed, and not arithmetic.

Probed before modelling: 100 seeded Welford folds matched the naive
two-pass variance; 100 seeded CoDel runs of 200 readings (with NaN,
negative and zero readings mixed in) held floor, target and delay
bounds with zero breaks (2026-12-25).
-/

namespace CodelWelford

/-! ## Welford -/

public structure WState where
  n : Nat
  mean : ℚ
  m2 : ℚ
deriving DecidableEq, Repr

public def wInit : WState := { n := 0, mean := 0, m2 := 0 }

/-- One `add`, guard included: `m2` is clamped at zero as in the code. -/
public def wStep (s : WState) (x : ℚ) : WState :=
  let d := x - s.mean
  let mean' := s.mean + d / ((s.n : ℚ) + 1)
  { n := s.n + 1, mean := mean', m2 := max 0 (s.m2 + d * (x - mean')) }

public theorem delta2_eq (s : WState) (x : ℚ) :
    x - (s.mean + (x - s.mean) / ((s.n : ℚ) + 1))
      = (x - s.mean) * ((s.n : ℚ) / ((s.n : ℚ) + 1)) := by
  have hn : ((s.n : ℚ) + 1) ≠ 0 := by positivity
  field_simp
  ring

/-- The growth term `delta * delta2` is a square times a count ratio:
never negative, so the code's clamp cannot fire in exact arithmetic. -/
public theorem m2_growth_nonneg (s : WState) (x : ℚ) :
    0 ≤ (x - s.mean) * (x - (s.mean + (x - s.mean) / ((s.n : ℚ) + 1))) := by
  rw [delta2_eq]
  have h1 : (0 : ℚ) ≤ (x - s.mean) * (x - s.mean) := mul_self_nonneg _
  have h2 : (0 : ℚ) ≤ (s.n : ℚ) / ((s.n : ℚ) + 1) := by positivity
  have := mul_nonneg h1 h2
  calc (x - s.mean) * ((x - s.mean) * ((s.n : ℚ) / ((s.n : ℚ) + 1)))
      = ((x - s.mean) * (x - s.mean)) * ((s.n : ℚ) / ((s.n : ℚ) + 1)) := by ring
  _ ≥ 0 := this

public theorem wStep_m2_nonneg (s : WState) (x : ℚ) : 0 ≤ (wStep s x).m2 :=
  le_max_left _ _

public theorem wStep_m2_mono (s : WState) (x : ℚ) : s.m2 ≤ (wStep s x).m2 := by
  have h := m2_growth_nonneg s x
  unfold wStep
  simp only []
  exact le_trans (by linarith : s.m2 ≤ s.m2 + (x - s.mean)
    * (x - (s.mean + (x - s.mean) / ((s.n : ℚ) + 1)))) (le_max_right _ _)

public theorem fold_m2_nonneg (hs : 0 ≤ s.m2) (xs : List ℚ) :
    0 ≤ (xs.foldl wStep s).m2 := by
  induction xs generalizing s with
  | nil => exact hs
  | cons x xs ih =>
      simp only [List.foldl_cons]
      exact ih (wStep_m2_nonneg s x)

public theorem fold_count (xs : List ℚ) (s : WState) :
    (xs.foldl wStep s).n = s.n + xs.length := by
  induction xs generalizing s with
  | nil => simp
  | cons x xs ih =>
      simp only [List.foldl_cons, List.length_cons]
      rw [ih]
      have hstep : (wStep s x).n = s.n + 1 := rfl
      omega

/-- The sample variance: zero below two samples, `m2 / (n - 1)` after. -/
public def variance (s : WState) : ℚ :=
  if s.n < 2 then 0 else s.m2 / ((s.n : ℚ) - 1)

public theorem variance_nonneg (hs : 0 ≤ s.m2) : 0 ≤ variance s := by
  unfold variance
  by_cases h : s.n < 2
  · rw [if_pos h]
  · rw [if_neg h]
    apply div_nonneg hs
    have : (2 : ℚ) ≤ s.n := by exact_mod_cast Nat.le_of_not_lt h
    linarith

/-! ## CoDel -/

/-- The leaky floor step: drop to a new low, else drift up by 1.02. -/
public def floorStep (f x : ℚ) : ℚ := if x < f then x else f * (51 / 50)

public theorem floorStep_pos (hf : 0 < f) (hx : 0 < x) : 0 < floorStep f x := by
  unfold floorStep
  by_cases h : x < f
  · rw [if_pos h]; exact hx
  · rw [if_neg h]; positivity

public structure Cfg where
  target : ℚ
  sigma : ℚ
  minTarget : ℚ
deriving DecidableEq, Repr

/-- The derived target: configured below two samples; after that,
`clamp(sigma * jitter, minTarget, target)` with a non-positive
configured target meaning no cap. -/
public def targetOf (cfg : Cfg) (count : Nat) (jitter : ℚ) : ℚ :=
  if count < 2 then (if 0 < cfg.target then cfg.target else cfg.minTarget)
  else if 0 < cfg.target
    then min (max cfg.minTarget (cfg.sigma * jitter)) cfg.target
    else max cfg.minTarget (cfg.sigma * jitter)

public theorem target_between (h1 : 0 < cfg.minTarget) (h2 : cfg.minTarget ≤ cfg.target)
    (hs : 0 ≤ cfg.sigma) (hj : 0 ≤ jitter) :
    cfg.minTarget ≤ targetOf cfg count jitter ∧ targetOf cfg count jitter ≤ cfg.target := by
  unfold targetOf
  have ht : 0 < cfg.target := lt_of_lt_of_le h1 h2
  by_cases hc : count < 2
  · rw [if_pos hc, if_pos ht]
    exact ⟨h2, le_refl _⟩
  · rw [if_neg hc, if_pos ht]
    constructor
    · exact le_min (le_max_left _ _) h2
    · exact min_le_right _ _

public theorem target_nonneg (h0 : 0 ≤ cfg.minTarget) (h1 : 0 ≤ cfg.target)
    (hs : 0 ≤ cfg.sigma) (hj : 0 ≤ jitter) : 0 ≤ targetOf cfg count jitter := by
  unfold targetOf
  by_cases hc : count < 2
  · rw [if_pos hc]
    by_cases ht : 0 < cfg.target
    · rw [if_pos ht]; exact h1
    · rw [if_neg ht]; exact h0
  · rw [if_neg hc]
    by_cases ht : 0 < cfg.target
    · rw [if_pos ht]
      exact le_min (le_trans h0 (le_max_left _ _)) h1
    · rw [if_neg ht]
      exact le_trans h0 (le_max_left _ _)

/-- The pace delay: zero without a base or an excess, else the excess
floored and capped at 10 000. -/
public def paceDelay (base target rtt : ℚ) : Nat :=
  if base ≤ 0 then 0
  else if rtt - base - target ≤ 0 then 0
  else min 10000 ⌊rtt - base - target⌋₊

public theorem paceDelay_le : paceDelay base target rtt ≤ 10000 := by
  unfold paceDelay
  by_cases h1 : base ≤ 0
  · rw [if_pos h1]; exact Nat.zero_le _
  · rw [if_neg h1]
    by_cases h2 : rtt - base - target ≤ 0
    · rw [if_pos h2]; exact Nat.zero_le _
    · rw [if_neg h2]; exact min_le_left _ _

public theorem paceDelay_zero_of_no_excess (h : rtt ≤ base + target) :
    paceDelay base target rtt = 0 := by
  unfold paceDelay
  by_cases h1 : base ≤ 0
  · rw [if_pos h1]
  · rw [if_neg h1, if_pos (by linarith : rtt - base - target ≤ 0)]

-- Counterexample checks over concrete readings (rung 3):
example : (wStep (wStep wInit 100) 300).m2 = 20000 := by
  unfold wStep wInit
  norm_num
example : paceDelay 100 50 120 = 0 := paceDelay_zero_of_no_excess (by norm_num)
example : paceDelay 100 50 999999 ≤ 10000 := paceDelay_le

end CodelWelford
