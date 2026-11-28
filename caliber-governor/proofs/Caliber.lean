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

end Caliber
