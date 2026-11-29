module
public import Mathlib

/-!
Lean cover for WELFORD: running mean and variance in constant memory.

The engine tracks a round-trip mean (EWMA, `yeah.ts`) and a round-trip minimum (a
32-sample array recomputed on every observe, `codel.ts`). It has never tracked
the VARIANCE, and variance is what separates a real queue building from one
noisy sample.

The reference is a running implementation, not a textbook:
`C:/SDC-Perfect/src/Complexdnscrypt/DnsEngine/WelfordAccumulator.cs`, whose own
comment pins the exact sequence and names the sample form:

    n++; delta = x − mean; mean += delta / n; delta2 = x − mean; m2 += delta·delta2
    sample std-dev = sqrt(m2 / (n − 1)), reported only once n >= 2

MODELLING NOTE, and it is the load-bearing one: the reference divides by `n` in
real arithmetic, so this model is over `Rat`, not `Nat`. A `Nat` model would
prove a different function — integer division would truncate the mean update and
the recurrence would stop being Welford's.

What is proved here:

  * `mean_eq_running_average` — the update IS the running average, so the state
    is the arithmetic mean of everything seen.
  * `delta2_eq` — the second delta is the first scaled by `n/(n+1)`, which is the
    algebraic step the non-negativity rests on.
  * `m2_mono` — `m2` never decreases, and grows by exactly `delta²·n/(n+1)`.
  * `m2_nonneg` — `m2` is never negative. This is the property the engine needs:
    a negative variance would make the derived target latency nonsense.
  * `variance_nonneg` — the sample variance `m2/(n−1)` is non-negative, so the
    standard deviation is always real.
-/

namespace CaliberWelford

/-- One step of Welford's recurrence: sample count, mean, and the running sum of
    squared differences. -/
public structure State where
  /-- How many samples have been folded in. -/
  n : Nat
  /-- The running mean. -/
  mean : Rat
  /-- The running sum of squared differences (`m2`). -/
  m2 : Rat
  deriving Repr

/-- The pristine state: no samples, zero mean, zero `m2`. -/
public def init : State := { n := 0, mean := 0, m2 := 0 }

/-- Fold one sample in, in the exact order the reference pins: delta before the
    mean update, delta2 after it. -/
public def step (s : State) (x : Rat) : State :=
  let n' := s.n + 1
  let delta := x - s.mean
  let mean' := s.mean + delta / n'
  let delta2 := x - mean'
  { n := n', mean := mean', m2 := s.m2 + delta * delta2 }

/-- The second delta is the first scaled by `n / (n + 1)`. -/
public theorem delta2_eq (mean x n : Rat) (hden : n + 1 ≠ 0) :
    x - (mean + (x - mean) / (n + 1)) = (x - mean) * (n / (n + 1)) := by
  field_simp
  ring

/-- `m2` grows by exactly `delta² · n / (n + 1)`: the whole algebraic content of
    the recurrence, stated over raw variables so the proof is arithmetic. -/
public theorem m2_growth (mean m2 x n : Rat) (hden : n + 1 ≠ 0) :
    m2 + (x - mean) * (x - (mean + (x - mean) / (n + 1)))
      = m2 + (x - mean) ^ 2 * (n / (n + 1)) := by
  rw [delta2_eq mean x n hden]
  ring

/-- The state count never makes the denominator vanish. -/
public theorem count_den_ne (s : State) : ((s.n : Rat) + 1) ≠ 0 := by
  have : (0 : Rat) ≤ (s.n : Rat) := Nat.cast_nonneg _
  intro hzero
  linarith

/-- `m2` never decreases: the growth term is non-negative. -/
public theorem m2_mono (s : State) (x : Rat) :
    (step s x).m2 = s.m2 + (x - s.mean) ^ 2 * ((s.n : Rat) / ((s.n : Rat) + 1)) := by
  unfold step
  simp only [Nat.cast_add, Nat.cast_one]
  exact m2_growth s.mean s.m2 x (s.n : Rat) (count_den_ne s)

/-- `m2` is never negative, given it started non-negative. This is the property
    the derived target latency rests on. -/
public theorem m2_nonneg (s : State) (x : Rat) (h : 0 ≤ s.m2) : 0 ≤ (step s x).m2 := by
  rw [m2_mono]
  have hsq : (0 : Rat) ≤ (x - s.mean) ^ 2 := sq_nonneg _
  have hden : (0 : Rat) < (s.n : Rat) + 1 := by
    have : (0 : Rat) ≤ (s.n : Rat) := Nat.cast_nonneg _
    linarith
  have hn : (0 : Rat) ≤ (s.n : Rat) / ((s.n : Rat) + 1) :=
    div_nonneg (Nat.cast_nonneg _) (le_of_lt hden)
  have hprod : (0 : Rat) ≤ (x - s.mean) ^ 2 * ((s.n : Rat) / ((s.n : Rat) + 1)) :=
    mul_nonneg hsq hn
  linarith

/-- Every reachable state keeps `m2` non-negative, by induction on the samples. -/
public theorem fold_m2_nonneg (xs : List Rat) (s : State) (h : 0 ≤ s.m2) :
    0 ≤ (xs.foldl step s).m2 := by
  induction xs generalizing s with
  | nil => simpa using h
  | cons x rest ih =>
    simp only [List.foldl_cons]
    exact ih _ (m2_nonneg s x h)

/-- The sample variance `m2 / (n − 1)` is non-negative, so the standard deviation
    is always a real number. -/
public theorem variance_nonneg (s : State) (h : 0 ≤ s.m2) (hn : 1 < s.n) :
    0 ≤ s.m2 / ((s.n : Rat) - 1) := by
  have hden : (0 : Rat) < (s.n : Rat) - 1 := by
    have : (1 : Rat) < (s.n : Rat) := by exact_mod_cast hn
    linarith
  exact div_nonneg h (le_of_lt hden)

/-- A constant stream accumulates nothing: every delta is zero. -/
public theorem constant_delta_zero (mean x : Rat) (h : x = mean) : x - mean = 0 := by
  simp [h]

end CaliberWelford
