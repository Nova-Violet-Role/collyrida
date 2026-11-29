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
@[expose] public def share (pool weight total : Nat) : Nat := pool * weight / total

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

/-! ## The charge accounting: what the provider actually bills

`governor.ts` v0.0.0 charged the REQUEST estimate only — the body length in
characters, four to a token — and never the completion. The provider bills
prompt AND completion, so on the live probe the governor charged 52 tokens
for a turn the provider billed 604: it was pacing a pipe it believed was
nearly empty.

The fix is a settlement, not a bigger estimate: the estimate goes in before
the send (the pace must happen before the bytes), and the provider's own
bill comes back after the response. The settlement charges the REST of the
bill, so the flow ends charged exactly what the provider billed, and a
settlement that arrives twice lands on the bill once.
-/

/-- The request estimate charged before the send: the body length in
characters, four to a token. -/
public def estimateTokens (bodyChars : Nat) : Nat := (bodyChars + 3) / 4

/-- What a flow has been charged for the turn in flight: `none` when nothing
is pending. The TypeScript carries this as `undefined`, and the distinction
carries weight: a turn that estimated nothing still owes the whole bill,
while a settled turn owes nothing at all. -/
public abbrev Pending := Option Nat

/-- How much is still owed once the provider's bill arrives: the bill minus
what was already charged, never negative — and zero when nothing is pending,
so a settled turn cannot be charged twice. -/
public def owed (pending : Pending) (billed : Nat) : Nat :=
  match pending with
  | none => 0
  | some estimated => max 0 (billed - estimated)

/-- Nothing pending means nothing owed: a second settlement is free. -/
public theorem owed_none_zero (billed : Nat) : owed none billed = 0 := by
  simp [owed]

/-- With a pending estimate, the settlement covers exactly the rest of the
bill: the truncated subtraction is the remainder, and the remainder is never
negative. -/
public theorem owed_eq_sub (estimated billed : Nat) :
    owed (some estimated) billed = billed - estimated := by
  simp only [owed]
  exact Nat.max_eq_right (Nat.zero_le _)

/-- One governed turn, charged in two steps: the estimate before the send and
the settlement after the response. -/
public def turnCharge (estimated billed : Nat) : Int :=
  (estimated : Int) + (owed (some estimated) billed : Int)

/-- The turn ends charged exactly what the provider billed. -/
public theorem turn_charge_is_billed (estimated billed : Nat) (h : estimated ≤ billed) :
    turnCharge estimated billed = (billed : Int) := by
  unfold turnCharge
  rw [owed_eq_sub estimated billed]
  have hcast : ((billed - estimated : ℕ) : ℤ) = (billed : ℤ) - (estimated : ℤ) := by
    rw [Nat.cast_sub h]
  rw [hcast]
  omega

/-- Refill then floor, with a SIGNED charge: a negative charge is a refund,
which is what an over-estimated request needs. -/
public def settleSigned (tokens : Int) (elapsed rate burst : Nat) (cost : Int) : Int :=
  max (debtFloor rate) (refill tokens elapsed rate burst - cost)

/-- Settling the bill cannot break the floor: the balance stays at or above
the debt the cap can repay. -/
public theorem settleSigned_ge_floor (tokens : Int) (elapsed rate burst : Nat) (cost : Int) :
    debtFloor rate ≤ settleSigned tokens elapsed rate burst cost :=
  le_max_left _ _

/-- So the settled balance still yields a deficit within the cap: the
settlement cannot put a flow into a debt it can never repay. -/
public theorem settleSigned_deficit_le_cap (tokens : Int) (elapsed rate burst : Nat) (cost : Int)
    (hrate : 0 < rate) :
    deficitOf (settleSigned tokens elapsed rate burst cost) rate ≤ MAX_PACE_MS :=
  deficit_le_cap _ _ hrate (settleSigned_ge_floor _ _ _ _ _)

/-- The settlement charge is never negative: a flow is never credited tokens
it was not charged. -/
public theorem owed_nonneg (pending : Pending) (billed : Nat) : 0 ≤ owed pending billed := by
  unfold owed
  split <;> omega

/-! ## Reading the provider's report

The provider's count arrives in the shape its SDK hands over. The AI SDK v5
counts `inputTokens.total` and `outputTokens.total`; the v4 SDK counts
`promptTokens` and `completionTokens`; both carry the wire block's own total
under `raw`. The TypeScript reads them in that order, so the model reads them
in that order. -/

/-- A provider's token report: the two halves it counted, and the wire
block's own total when it sent one. -/
public structure Usage where
  /-- Tokens the provider counted for the request. -/
  inputTokens : Nat
  /-- Tokens the provider counted for the completion. -/
  outputTokens : Nat
  /-- The wire block's own total, when the provider sent one. -/
  rawTotal : Option Nat
  deriving DecidableEq

/-- What the provider billed: the wire total when it sent one, otherwise the
two halves it counted. -/
public def billedOf (usage : Usage) : Nat :=
  match usage.rawTotal with
  | some total => total
  | none => usage.inputTokens + usage.outputTokens

/-- Without a wire total, the bill is the two halves. -/
public theorem billedOf_halves (input output : Nat) :
    billedOf { inputTokens := input, outputTokens := output, rawTotal := none } = input + output := by
  simp [billedOf]

/-- With a wire total, the wire total is the bill. -/
public theorem billedOf_raw (input output total : Nat) :
    billedOf { inputTokens := input, outputTokens := output, rawTotal := some total } = total := by
  simp [billedOf]

/-- A report is well formed when its wire total, if it sent one, covers the
request half. The provider's total is the sum of its halves, so this holds
for every honest provider. -/
public def Usage.wellFormed (usage : Usage) : Prop :=
  match usage.rawTotal with
  | none => True
  | some total => usage.inputTokens ≤ total

/-- The bill covers the request half: a settlement never charges less than
the request already charged, so a flow is never credited. -/
public theorem billed_ge_input (usage : Usage) (hw : usage.wellFormed) :
    usage.inputTokens ≤ billedOf usage := by
  cases usage with
  | mk input output raw =>
      cases raw with
      | none => simp [billedOf]
      | some total =>
          simp [Usage.wellFormed] at hw
          simp [billedOf]
          omega

end CaliberGovernor
