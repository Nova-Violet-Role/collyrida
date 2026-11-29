module
public import Mathlib

/-!
Lean cover for the Caliber governor's window law (packages/llm/src/caliber/yeah.ts)
and the CoDel pace rule (codel.ts).

The law's window `cwnd` is a flow multiplier that must stay inside [1, 16] on
every transition — the no-restraint safety property. Here `cwnd` is modelled as
a real, so the bound argument is plain arithmetic. The integer truth of the
branch that the real model approximates (`shed`, whose shift is natural-number
division and is therefore zero below 8) is proven faithfully in
`CaliberActuator.lean`.

Built by `lake build` under the `Cover` library: a broken proof fails the build.
-/

noncomputable section

namespace Caliber

/-- CoDel pace cap in milliseconds (codel.ts: `Math.min(10_000, …)`). -/
public def CODEL_CAP : ℝ := 10000

-- Slow start, fast sample: double, capped at 16.
public def slowStartFast (cwnd : ℝ) : ℝ := min (cwnd * 2) 16

-- Slow start, first competition: halve (integer floor), floored at 1.
public def slowStartCongested (cwnd : ℝ) : ℝ := max (⌊cwnd / 2⌋ : ℝ) 1

-- Fast path growth: +1, capped at 16.
public def fastGrow (cwnd : ℝ) : ℝ := min (cwnd + 1) 16

-- Precautionary shed before loss: subtract min(q, cwnd / 8), floored at 1.
-- The real ideal of the branch; the integer behaviour (`cwnd >> 3`, which is
-- zero for every window below 8) is proven in CaliberActuator.shed_zero_below_eight.
public def shed (cwnd q : ℝ) : ℝ := max (cwnd - min q (cwnd / 8)) 1

-- Loss with proven contention: full halve (integer floor), floored at 1.
public def lossFull (cwnd : ℝ) : ℝ := max (⌊cwnd / 2⌋ : ℝ) 1

-- Gentle loss: clamp the floored backlog between lo = max(cwnd/2, 1) and
-- hi = max(cwnd, 1).
public def lossGentle (cwnd qPackets : ℝ) : ℝ :=
  max (min (⌊qPackets⌋ : ℝ) (max cwnd 1)) (max (cwnd / 2) 1)

public theorem window_bound_slow_start_fast {cwnd : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) :
    1 ≤ slowStartFast cwnd ∧ slowStartFast cwnd ≤ 16 := by
  unfold slowStartFast
  constructor
  · exact le_min (by nlinarith [h.1]) (by norm_num)
  · exact min_le_right _ _

public theorem window_bound_slow_start_congested {cwnd : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) :
    1 ≤ slowStartCongested cwnd ∧ slowStartCongested cwnd ≤ 16 := by
  unfold slowStartCongested
  constructor
  · exact le_max_right _ _
  · have hf : (⌊cwnd / 2⌋ : ℝ) ≤ cwnd / 2 := Int.floor_le (cwnd / 2)
    have hhalf : cwnd / 2 ≤ cwnd := by nlinarith [h.1]
    exact max_le (le_trans (le_trans hf hhalf) h.2) (by norm_num)

public theorem window_bound_fast_grow {cwnd : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) :
    1 ≤ fastGrow cwnd ∧ fastGrow cwnd ≤ 16 := by
  unfold fastGrow
  constructor
  · exact le_min (by linarith) (by norm_num)
  · exact min_le_right _ _

public theorem window_bound_shed {cwnd q : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) (hq : 0 ≤ q) :
    1 ≤ shed cwnd q ∧ shed cwnd q ≤ 16 := by
  unfold shed
  constructor
  · exact le_max_right _ _
  · have hmin : 0 ≤ min q (cwnd / 8) := le_min hq (by nlinarith [h.1])
    have hsub : cwnd - min q (cwnd / 8) ≤ cwnd := by linarith
    exact max_le (le_trans hsub h.2) (by norm_num)

public theorem window_bound_loss_full {cwnd : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) :
    1 ≤ lossFull cwnd ∧ lossFull cwnd ≤ 16 := by
  unfold lossFull
  constructor
  · exact le_max_right _ _
  · have hf : (⌊cwnd / 2⌋ : ℝ) ≤ cwnd / 2 := Int.floor_le (cwnd / 2)
    have hhalf : cwnd / 2 ≤ cwnd := by nlinarith [h.1]
    exact max_le (le_trans (le_trans hf hhalf) h.2) (by norm_num)

public theorem window_bound_loss_gentle {cwnd qPackets : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) :
    1 ≤ lossGentle cwnd qPackets ∧ lossGentle cwnd qPackets ≤ 16 := by
  unfold lossGentle
  have hhi_le : max cwnd 1 ≤ 16 := max_le h.2 (by norm_num)
  constructor
  · exact le_trans (le_max_right _ _) (le_max_right _ _)
  · have hclamp : max (min (⌊qPackets⌋ : ℝ) (max cwnd 1)) (max (cwnd / 2) 1) ≤ max cwnd 1 := by
      apply max_le
      · exact min_le_right _ _
      · exact max_le (le_trans (by nlinarith [h.1]) (le_max_left _ _)) (le_max_right _ _)
    exact le_trans hclamp hhi_le

-- The window never exceeds 16 and never drops below 1 from any valid state,
-- regardless of which branch the real measurements select.
public theorem window_bound_all {cwnd q qPackets : ℝ} (h : 1 ≤ cwnd ∧ cwnd ≤ 16) (hq : 0 ≤ q) :
    (1 ≤ slowStartFast cwnd ∧ slowStartFast cwnd ≤ 16) ∧
    (1 ≤ slowStartCongested cwnd ∧ slowStartCongested cwnd ≤ 16) ∧
    (1 ≤ fastGrow cwnd ∧ fastGrow cwnd ≤ 16) ∧
    (1 ≤ shed cwnd q ∧ shed cwnd q ≤ 16) ∧
    (1 ≤ lossFull cwnd ∧ lossFull cwnd ≤ 16) ∧
    (1 ≤ lossGentle cwnd qPackets ∧ lossGentle cwnd qPackets ≤ 16) :=
  ⟨window_bound_slow_start_fast h, window_bound_slow_start_congested h,
   window_bound_fast_grow h, window_bound_shed h hq,
   window_bound_loss_full h, window_bound_loss_gentle h⟩

-- CoDel pace rule (codel.ts): pace = min(10000, floor(excess)) when excess > 0,
-- else 0. The pace is non-negative, capped at 10000, and zero exactly when the
-- excess is below 1.
public def codelPace (base target rtt : ℝ) : ℝ :=
  if rtt - base - target ≤ 0 then 0 else min CODEL_CAP (⌊rtt - base - target⌋ : ℝ)

public theorem codel_pace_nonneg (base target rtt : ℝ) : 0 ≤ codelPace base target rtt := by
  unfold codelPace
  split
  · norm_num
  · rename_i hc
    have hpos : 0 < rtt - base - target := by linarith
    have hz : 0 ≤ ⌊rtt - base - target⌋ := Int.floor_nonneg.mpr (le_of_lt hpos)
    have hfloor : 0 ≤ (⌊rtt - base - target⌋ : ℝ) := by exact_mod_cast hz
    exact le_min (by norm_num [CODEL_CAP]) hfloor

public theorem codel_pace_cap (base target rtt : ℝ) : codelPace base target rtt ≤ CODEL_CAP := by
  unfold codelPace
  split
  · norm_num [CODEL_CAP]
  · exact min_le_left _ _

public theorem codel_pace_eq_zero_of_le (base target rtt : ℝ) (h : rtt - base - target ≤ 0) :
    codelPace base target rtt = 0 := by
  unfold codelPace
  simp [h]

public theorem codel_pace_eq_zero_of_lt_one (base target rtt : ℝ) (hpos : 0 < rtt - base - target)
    (hlt : rtt - base - target < 1) : codelPace base target rtt = 0 := by
  unfold codelPace
  have hnot : ¬ (rtt - base - target ≤ 0) := not_le_of_gt hpos
  simp only [hnot, ↓reduceIte]
  have hzint : ⌊rtt - base - target⌋ ≤ 0 := by
    have hlt1 : ⌊rtt - base - target⌋ < (1 : ℤ) := Int.floor_lt.mpr (by exact_mod_cast hlt)
    omega
  have hfloor_le : (⌊rtt - base - target⌋ : ℝ) ≤ 0 := by exact_mod_cast hzint
  have hmin_le : min CODEL_CAP (⌊rtt - base - target⌋ : ℝ) ≤ 0 := le_trans (min_le_right _ _) hfloor_le
  have hmin_ge : 0 ≤ min CODEL_CAP (⌊rtt - base - target⌋ : ℝ) :=
    le_min (by norm_num [CODEL_CAP]) (by exact_mod_cast (Int.floor_nonneg.mpr (le_of_lt hpos)))
  linarith

public theorem codel_pace_ne_zero_of_ge_one (base target rtt : ℝ) (h : 1 ≤ rtt - base - target) :
    codelPace base target rtt ≠ 0 := by
  unfold codelPace
  split
  · rename_i hc
    linarith
  · rename_i hc
    intro hz
    have hfloor_pos : 0 < (⌊rtt - base - target⌋ : ℝ) := by
      have hzint : 0 < ⌊rtt - base - target⌋ := Int.floor_pos.mpr h
      exact_mod_cast hzint
    have hmin_pos : 0 < min CODEL_CAP (⌊rtt - base - target⌋ : ℝ) :=
      lt_min (by norm_num [CODEL_CAP]) hfloor_pos
    linarith

public theorem codel_pace_zero_iff_lt_one (base target rtt : ℝ) :
    codelPace base target rtt = 0 ↔ rtt - base - target < 1 := by
  constructor
  · intro hz
    by_contra hge
    have hge1 : 1 ≤ rtt - base - target := by linarith
    exact codel_pace_ne_zero_of_ge_one base target rtt hge1 hz
  · intro hlt
    by_cases hle : rtt - base - target ≤ 0
    · exact codel_pace_eq_zero_of_le base target rtt hle
    · have hpos : 0 < rtt - base - target := by linarith
      exact codel_pace_eq_zero_of_lt_one base target rtt hpos hlt

/-! ## CoDel observation sanity

`codel.ts` v0.0.0 pushed every observed value into the sliding minimum, so one
`NaN`, one negative, or one `Infinity` poisoned `Math.min` and silenced the
pacing signal for the whole window. Measured on the live suite: one `NaN`
after a healthy 500 ms sample drove the reported baseline to 0, and a pace
query with `NaN` returned `NaN` as a delay.

The fix is a guard at INGEST: a reading enters the window only when it is a
usable duration, and a pace query that is not a usable duration paces nothing.

Modelling assumptions, stated because they are what the model cannot carry:

* `Reading` keeps the three shapes the wire can deliver: a finite duration,
  `NaN`, and `Infinity`. JavaScript's `Number` carries all three; the model
  has no other.
* `usable` is `finite` and STRICTLY positive. Strictly positive, because the
  shipped pace rule treats a baseline of `0` the same as no baseline
  (`if (base <= 0) return 0`), so a zero-millisecond reading is a measurement
  the pace rule cannot use — refusing it at ingest keeps the last good
  baseline instead of zeroing it.
* The window is modelled as the list of readings it holds. The shipped code
  also slides a cap over the list; the cap can only REMOVE the oldest
  reading, so it cannot introduce an unusable one and cannot make a usable
  baseline negative. The properties below hold with or without the cap.
* The sliding minimum over readings follows `Math.min`: `NaN` poisons,
  `Infinity` loses to any finite value.
-/

/-- A reading as the wire delivers it: a duration, or one of the two values
JavaScript's `Number` carries that are not finite durations. -/
public inductive Reading where
  /-- A finite duration in milliseconds. -/
  | finite (v : ℝ)
  /-- The value that makes every comparison false. -/
  | nan
  /-- The value that is larger than every finite duration. -/
  | infinity
  deriving DecidableEq

/-- `Number.isFinite(x) && x > 0`: a reading is usable when it is a strictly
positive finite duration. The two refusals fail differently — `NaN` makes
every comparison false, `Infinity` makes the baseline infinite — and the
model keeps them apart for exactly that reason. -/
public def Reading.usable : Reading → Prop
  | .finite v => 0 < v
  | .nan => False
  | .infinity => False

instance : DecidablePred Reading.usable := fun r => by
  unfold Reading.usable
  cases r with
  | finite v => infer_instance
  | nan => exact isFalse (fun h => False.elim h)
  | infinity => exact isFalse (fun h => False.elim h)

/-- `Math.min` over the shapes this model knows: `NaN` poisons everything,
`Infinity` loses to any other value, and two finite values take the smaller. -/
public def minReading : Reading → Reading → Reading
  | .nan, _ => .nan
  | _, .nan => .nan
  | .infinity, r => r
  | r, .infinity => r
  | .finite a, .finite b => .finite (min a b)

/-- The window's raw minimum, the way the shipped code computes it over the
sample array. An empty window has no minimum, and the shipped code starts
from `Infinity`. -/
public def rawMin : List Reading → Reading
  | [] => .infinity
  | r :: rs => minReading r (rawMin rs)

/-- The baseline the shipped code reports: the raw minimum, or zero when that
minimum is not a finite number — `Number.isFinite(this.min) ? this.min : 0`. -/
public def reportedBaseline : List Reading → ℝ
  | [] => 0
  | rs => match rawMin rs with
    | .finite v => v
    | .nan => 0
    | .infinity => 0

/-- The pace the shipped code computes from a baseline: nothing when the
baseline is not positive (`if (base <= 0) return 0`), otherwise the pace rule
proved above. -/
public def paceWithBaseline (base target rtt : ℝ) : ℝ :=
  if base ≤ 0 then 0 else codelPace base target rtt

/-- The guarded window: a reading enters the window only when it is usable.
This is the whole change — `observe` refuses what it cannot measure. -/
public def observeGuarded : List Reading → Reading → List Reading
  | ws, r => if r.usable then r :: ws else ws

/-! ## The shipped form, kept executing as the counterexample -/

/-- One `NaN` sample poisons the whole minimum, exactly as `Math.min` does. -/
public theorem rawMin_nan_poisoned : rawMin [.finite 500, .nan] = .nan := by
  simp [rawMin, minReading]

/-- And the shipped baseline then reads zero: the measurement is gone. -/
public theorem reportedBaseline_nan_zero : reportedBaseline [.finite 500, .nan] = 0 := by
  simp [reportedBaseline, rawMin, minReading]

/-- Which silences the pace rule completely, even though a 500 ms sample was
measured and the excess above baseline plus target is 7500 ms. -/
public theorem pace_nan_silenced :
    paceWithBaseline (reportedBaseline [.finite 500, .nan]) 2000 10000 = 0 := by
  unfold paceWithBaseline
  rw [if_pos (by norm_num [reportedBaseline, rawMin, minReading])]

/-- The same window without the poison paces as it should. -/
public theorem pace_healthy :
    paceWithBaseline (reportedBaseline [.finite 500]) 2000 10000 = 7500 := by
  unfold paceWithBaseline
  rw [if_neg (by norm_num [reportedBaseline, rawMin, minReading])]
  norm_num [codelPace, CODEL_CAP, reportedBaseline, rawMin, minReading]

/-- One negative sample poisons it the other way: the baseline becomes
negative, and the shipped code treats a non-positive baseline as no baseline. -/
public theorem reportedBaseline_negative :
    reportedBaseline [.finite 500, .finite (-100)] = -100 := by
  norm_num [reportedBaseline, rawMin, minReading]

/-- Which also silences the pace rule. -/
public theorem pace_negative_silenced :
    paceWithBaseline (reportedBaseline [.finite 500, .finite (-100)]) 2000 10000 = 0 := by
  unfold paceWithBaseline
  rw [if_pos (by norm_num [reportedBaseline, rawMin, minReading])]

/-- One `Infinity` sample alone poisons it too: the minimum is infinite, and
the shipped code reads zero for a non-finite minimum. -/
public theorem reportedBaseline_infinity_zero : reportedBaseline [.infinity] = 0 := by
  simp [reportedBaseline, rawMin, minReading]

/-! ## The guarded window keeps the measurement -/

/-- Every reading the guarded window holds is usable. The guard is the whole
invariant: the window never holds a reading the pace rule cannot use. -/
public theorem observeGuarded_usable : ∀ (ws : List Reading) (r : Reading),
    (∀ y ∈ ws, y.usable) → ∀ y ∈ observeGuarded ws r, y.usable
  | [], r, hall, y, hy => by
      by_cases h : r.usable
      · simp [observeGuarded, h] at hy
        subst hy
        exact h
      · simp [observeGuarded, h] at hy
  | w :: ws, r, hall, y, hy => by
      by_cases h : r.usable
      · simp [observeGuarded, h] at hy
        rcases hy with hy1 | hy2 | hy3
        · subst hy1
          exact h
        · subst hy2
          exact hall _ (by simp)
        · exact hall _ (by simp [hy3])
      · simp [observeGuarded, h] at hy
        rcases hy with hy1 | hy2
        · subst hy1
          exact hall _ (by simp)
        · exact hall _ (by simp [hy2])

/-- The guarded window never empties: a refused reading leaves the window as
it was. -/
public theorem observeGuarded_ne_nil {ws : List Reading} (hne : ws ≠ []) (r : Reading) :
    observeGuarded ws r ≠ [] := by
  by_cases h : r.usable
  · simp [observeGuarded, h]
  · simp [observeGuarded, h, hne]

/-- The minimum over a window whose readings are all usable is a finite
strictly positive duration. -/
public theorem rawMin_usable_finite : ∀ (ws : List Reading),
    (∀ y ∈ ws, y.usable) → ws ≠ [] → ∃ v, rawMin ws = .finite v ∧ 0 < v
  | [], hall, hne => by simp at hne
  | w :: ws, hall, hne => by
      have hw : w.usable := hall w (by simp)
      cases w with
      | finite v =>
          have hv : 0 < v := by simpa [Reading.usable] using hw
          by_cases htail : ws = []
          · refine ⟨v, ?_, hv⟩
            simp [rawMin, minReading, htail]
          · obtain ⟨m, hm, hmv⟩ :=
              rawMin_usable_finite ws (fun z hz => hall z (by simp [hz])) htail
            refine ⟨min v m, ?_, lt_min hv hmv⟩
            simp [rawMin, minReading, hm]
      | nan => exact False.elim (by simpa [Reading.usable] using hw)
      | infinity => exact False.elim (by simpa [Reading.usable] using hw)

/-- The headline: after a guarded observation, the baseline the code reports
is a strictly positive duration whenever the window holds a reading — so the
pacing signal keeps working. -/
public theorem guarded_baseline_pos {ws : List Reading} {r : Reading}
    (hall : ∀ y ∈ ws, y.usable) (hne : ws ≠ []) :
    0 < reportedBaseline (observeGuarded ws r) := by
  have hmem : ∀ y ∈ observeGuarded ws r, y.usable :=
    observeGuarded_usable ws r hall
  have hne' : observeGuarded ws r ≠ [] := observeGuarded_ne_nil hne r
  obtain ⟨v, hv, hv0⟩ := rawMin_usable_finite (observeGuarded ws r) hmem hne'
  simp [reportedBaseline, hv]
  exact hv0

/-- And the guarded baseline paces exactly as the proved pace rule says: the
guard is a no-op on healthy traffic. -/
public theorem guarded_pace_eq_codelPace {ws : List Reading} {r : Reading}
    (hall : ∀ y ∈ ws, y.usable) (hne : ws ≠ []) (target rtt : ℝ) :
    paceWithBaseline (reportedBaseline (observeGuarded ws r)) target rtt
      = codelPace (reportedBaseline (observeGuarded ws r)) target rtt := by
  unfold paceWithBaseline
  rw [if_neg (not_le.mpr (guarded_baseline_pos hall hne))]

end Caliber
