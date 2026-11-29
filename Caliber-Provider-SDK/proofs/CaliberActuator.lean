module
public import Mathlib

/-!
Lean cover for the Caliber actuator as wired (packages/llm/src/caliber/):
`rateFor` and the precautionary shed from yeah.ts, and the pace delay from
governor.ts.

`Caliber.lean` models the window as a real; this file models the integer truth
of the same branches, because the JavaScript uses natural-number operations
(`cwnd >> 3` is floor division by 8, `Math.floor` is floor division) and those
differ from the real ideal in exactly the region that matters here.

Two findings are stated as theorems rather than prose:

* `shed_zero_below_eight` — the precautionary shed is inert for every window
  below 8, because `cwnd >> 3` is zero there. The branch still increments the
  congestion counter and flips the mode, so it spends a signal for nothing.
* `deficitOf_zero_rate` — with a zero pace rate the bucket reports no deficit
  however deep it is, so a drained flow sends without limit. `effectiveRate_pos`
  is the invariant that rules it out: the rate handed to the deficit rule is
  always positive.
-/

namespace CaliberActuator

/-- The window ceiling (types.ts: `YEAH.MAX_WINDOW`). -/
public def MAX_WINDOW : Nat := 16

/-- The pace ceiling in milliseconds (governor.ts: `MAX_PACE_MS`). -/
public def MAX_PACE_MS : Nat := 10000

/-- The precautionary-shed shift (types.ts: `YEAH.EPSILON_SHIFT`). -/
public def EPSILON_SHIFT : Nat := 3

/-- `2 ^ EPSILON_SHIFT`, the divisor the shift implements. -/
public def SHED_DIV : Nat := 2 ^ EPSILON_SHIFT

public theorem shed_div_eq_eight : SHED_DIV = 8 := by decide

/-! ## The window scales the share (yeah.ts `rateFor`) -/

/-- `rateFor`: the window multiplies the fair share, floored. -/
public def rateFor (share cwnd : Nat) : Nat := share * cwnd / MAX_WINDOW

/-- No window ever asks for more than the whole share. -/
public theorem rateFor_le (share cwnd : Nat) (h : cwnd ≤ MAX_WINDOW) : rateFor share cwnd ≤ share := by
  unfold rateFor MAX_WINDOW
  calc share * cwnd / 16 ≤ share * 16 / 16 := Nat.div_le_div_right (Nat.mul_le_mul_left share h)
    _ = share := Nat.mul_div_cancel _ (by norm_num)

/-- The open window takes the whole share, and not more. -/
public theorem rateFor_full (share : Nat) : rateFor share MAX_WINDOW = share := by
  unfold rateFor MAX_WINDOW
  exact Nat.mul_div_cancel _ (by norm_num)

/-- The rate vanishes exactly when the scaled share is under one token. -/
public theorem rateFor_eq_zero_iff (share cwnd : Nat) :
    rateFor share cwnd = 0 ↔ share * cwnd < MAX_WINDOW := by
  unfold rateFor MAX_WINDOW
  constructor
  · intro h
    by_contra hge
    push_neg at hge
    have hpos : 0 < share * cwnd / 16 := Nat.div_pos hge (by norm_num)
    omega
  · intro h
    exact Nat.div_eq_of_lt h

/-- The rate is positive as soon as the scaled share reaches one window unit. -/
public theorem rateFor_pos (share cwnd : Nat) (h : MAX_WINDOW ≤ share * cwnd) : 0 < rateFor share cwnd := by
  unfold rateFor MAX_WINDOW
  exact Nat.div_pos h (by norm_num)

/-! ## The ceiling as a parameter (a congestion preset turns this knob)

`MAX_WINDOW` is fixed at the reference's 16, and `Governor` built every law with
no argument, so the window ceiling could not be configured at all — the third
family, congestion, had no lever while the other two did. Generalising the
ceiling is what lets a preset shape the window.

Two properties are needed for that to be safe:

* `rateForIn_le` — however the ceiling is set, a window at or below it never
  asks for more than the whole share. The bound the engine relies on is a
  property of the ceiling, not of the number 16.
* `rateForIn_antitone` — a narrower ceiling never offers a larger rate. That is
  what makes a narrower window mean "less arriving at once" rather than merely
  "a different number".
-/

/-- `rateFor` with the ceiling as a parameter. -/
public def rateForIn (share cwnd maxWindow : Nat) : Nat := share * cwnd / maxWindow

/-- No window at or below the ceiling asks for more than the whole share,
    whatever the ceiling is. -/
public theorem rateForIn_le (share cwnd maxWindow : Nat) (hm : 0 < maxWindow)
    (h : cwnd ≤ maxWindow) : rateForIn share cwnd maxWindow ≤ share := by
  unfold rateForIn
  calc share * cwnd / maxWindow ≤ share * maxWindow / maxWindow :=
        Nat.div_le_div_right (Nat.mul_le_mul_left share h)
    _ = share := Nat.mul_div_cancel _ hm

/-- At the reference's ceiling the parameterised form is the original. -/
public theorem rateForIn_max_window (share cwnd : Nat) :
    rateForIn share cwnd MAX_WINDOW = rateFor share cwnd := by
  unfold rateForIn rateFor
  rfl

/-- A narrower ceiling never offers a larger rate: the preset's monotonicity.
    `0 < small` is not decoration — with a zero ceiling the theorem is false,
    because Lean's `Nat` division by zero is 0 and the right-hand side would
    collapse while the left stays positive. -/
public theorem rateForIn_antitone (share cwnd small large : Nat) (hs : 0 < small)
    (h : small ≤ large) : rateForIn share cwnd large ≤ rateForIn share cwnd small := by
  unfold rateForIn
  rw [Nat.le_div_iff_mul_le hs]
  calc share * cwnd / large * small ≤ share * cwnd / large * large := Nat.mul_le_mul_left _ h
    _ ≤ share * cwnd := Nat.div_mul_le_self _ _

/-- A zero ceiling yields zero rather than the port's `Infinity`: Lean's `Nat`
    division by zero is 0 and JavaScript's is not, so the caller must refuse a
    zero ceiling instead of relying on the division. -/
public theorem rateForIn_zero_ceiling (share cwnd : Nat) : rateForIn share cwnd 0 = 0 := by
  unfold rateForIn
  simp

/-! ## The zero-rate hole and its fix

governor.ts guards the deficit with `rate > 0`. That guard is not a guarantee:
`rateFor` can be zero (any share under 16 tokens/min at a closed window), and
then the bucket never refills and never reports a deficit. The fix is to floor
the rate handed to the deficit rule at one token per minute, which makes the
guard always true rather than sometimes false. -/

/-- The rate actually handed to the deficit rule: never zero. -/
public def effectiveRate (share cwnd : Nat) : Nat := max 1 (rateFor share cwnd)

/-- The fixed rate is always positive, so the deficit rule always applies. -/
public theorem effectiveRate_pos (share cwnd : Nat) : 0 < effectiveRate share cwnd :=
  lt_of_lt_of_le (by norm_num) (le_max_left _ _)

/-- The fix never inflates a healthy rate: it is the identity above one. -/
public theorem effectiveRate_eq_of_pos (share cwnd : Nat) (h : 0 < rateFor share cwnd) :
    effectiveRate share cwnd = rateFor share cwnd := by
  unfold effectiveRate
  exact Nat.max_eq_right (by omega)

/-! ## The precautionary shed (yeah.ts `shed`) -/

/-- `shed`: `min(q / GAMMA, cwnd >> EPSILON_SHIFT)` with `GAMMA = 1`. -/
public def shed (q cwnd : Nat) : Nat := min q (cwnd / SHED_DIV)

/-- Below 8 the shed is zero: the branch spends a congestion signal and removes
nothing. This is the porting artifact the window compression created. -/
public theorem shed_zero_below_eight (q cwnd : Nat) (h : cwnd < 8) : shed q cwnd = 0 := by
  unfold shed
  rw [shed_div_eq_eight, Nat.div_eq_of_lt h]
  exact Nat.min_eq_right (Nat.zero_le q)

/-- From 8 up the shed is the floor of `cwnd / 8`, as the reference intends. -/
public theorem shed_eq_of_le (q cwnd : Nat) (h : cwnd / 8 ≤ q) : shed q cwnd = cwnd / 8 := by
  unfold shed
  rw [shed_div_eq_eight]
  exact Nat.min_eq_right h

/-- The repaired shed: at least one window unit, so the branch always bites. -/
public def shedFixed (q cwnd : Nat) : Nat := max 1 (shed q cwnd)

/-- The repair removes at least one unit at every window, which is what makes a
congested sample cost something below the divisor. -/
public theorem shed_fixed_pos (q cwnd : Nat) : 0 < shedFixed q cwnd :=
  lt_of_lt_of_le (by norm_num) (le_max_left _ _)

/-- The repair is faithful where the shift already bites: above the divisor it
sheds exactly `cwnd / 8`, never more. -/
public theorem shed_fixed_eq_of_le (q cwnd : Nat) (h : cwnd / 8 ≤ q) (h2 : 1 ≤ cwnd / 8) :
    shedFixed q cwnd = cwnd / 8 := by
  unfold shedFixed
  rw [shed_eq_of_le q cwnd h]
  exact Nat.max_eq_right h2

/-- At the open window the repaired shed removes two units, matching the
reference ratio (16/8) rather than the single unit the raw shift gives. -/
public theorem shed_fixed_at_open (q : Nat) (hq : 2 ≤ q) : shedFixed q 16 = 2 := by
  unfold shedFixed shed
  rw [shed_div_eq_eight]
  have h : min q 2 = 2 := Nat.min_eq_right hq
  rw [h]
  exact Nat.max_eq_right (by norm_num)

/-! ## The pace delay (governor.ts `paceDelayMs`) -/

/-- `deficitOf`: how long the drained tokens take to refill, floored. -/
public def deficitOf (deficitTokens rate : Nat) : Nat :=
  if rate = 0 then 0 else deficitTokens / rate

/-- A zero rate reports no deficit at any depth — the hole, stated. -/
public theorem deficitOf_zero_rate (d : Nat) : deficitOf d 0 = 0 := by
  unfold deficitOf
  simp

/-- With a positive rate the deficit is zero exactly when the debt is under one
token-time, which is the honest analogue of the CoDel zero rule. -/
public theorem deficitOf_zero_iff (d rate : Nat) (h : 0 < rate) :
    deficitOf d rate = 0 ↔ d < rate := by
  unfold deficitOf
  rw [if_neg (by omega)]
  constructor
  · intro hz
    by_contra hge
    push_neg at hge
    have hpos : 0 < d / rate := Nat.div_pos hge h
    omega
  · intro hlt
    exact Nat.div_eq_of_lt hlt

/-- `paceDelay`: the larger of the CoDel signal and the bucket deficit, capped. -/
public def paceDelay (codel deficit : Nat) : Nat := min MAX_PACE_MS (max codel deficit)

/-- No pace ever exceeds the cap. -/
public theorem paceDelay_le_cap (codel deficit : Nat) : paceDelay codel deficit ≤ MAX_PACE_MS :=
  Nat.min_le_left _ _

/-- A clean CoDel and an empty debt pace nothing. -/
public theorem paceDelay_zero (codel deficit : Nat) (h1 : codel = 0) (h2 : deficit = 0) :
    paceDelay codel deficit = 0 := by
  unfold paceDelay
  rw [h1, h2, Nat.max_zero]
  exact Nat.min_eq_right (Nat.zero_le MAX_PACE_MS)

/-- The interactive exemption: an interactive send is charged but never delayed. -/
public def paceDelayTin (exempt : Bool) (codel deficit : Nat) : Nat :=
  if exempt then 0 else paceDelay codel deficit

/-- An exempt send never waits, whatever the codel and the debt say. -/
public theorem interactive_never_paces (codel deficit : Nat) : paceDelayTin true codel deficit = 0 := by simp [paceDelayTin]

/-! ## Fair share (cake.ts `fairShare`) -/

/-- `fairShare`: the pool split by weight, floored. -/
public def fairShare (pool weight total : Nat) : Nat := pool * weight / total

/-- No flow is ever handed more than the whole pool. -/
public theorem fairShare_le_pool (pool weight total : Nat) (ht : 0 < total) (h : weight ≤ total) :
    fairShare pool weight total ≤ pool := by
  unfold fairShare
  calc pool * weight / total ≤ pool * total / total := Nat.div_le_div_right (Nat.mul_le_mul_left pool h)
    _ = pool := Nat.mul_div_cancel pool ht

/-- A lone flow takes the whole pool, and not more. -/
public theorem fairShare_single (pool total : Nat) (ht : 0 < total) :
    fairShare pool total total = pool := by
  unfold fairShare
  exact Nat.mul_div_cancel pool ht

end CaliberActuator
