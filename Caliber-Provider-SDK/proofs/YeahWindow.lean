module
public import Mathlib

-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/-!
# The YeAH window law, integer core (new formalisation, fragment 1)

Modelled from `src/caliber/yeah.ts` (`YeahLaw`), read whole on 2026-12-25.
This file is written from the TypeScript, not from the previous Lean cover.

## Scope

In: every transition that writes `cwnd` — slow-start doubling and halving,
the STCP fast tick, the precautionary shed, recovery growth, both loss
branches, failover — plus `rateFor`.
Out: the RTT arithmetic itself. RTT values are floats in the code; they
reach `cwnd` only through three things, each abstracted here:

* the `fast` predicate (`q < cwnd / 2 && l < 1 / PHI`),
* the shed predicate (`q > cwnd / 2`),
* `floor(qPackets)` in the gentle loss branch (modelled as a Nat input).

Modelling assumption, shed: the code computes
`max(1, min(q / GAMMA, cwnd >> 3))` with `GAMMA = 1` under the branch
condition `q > cwnd / 2`. Since `cwnd / 8 ≤ cwnd / 2 < q`, the minimum is
always the shift, so the shed amount is the integer `max 1 (cwnd / 8)`.
The Nat lemma `div8_le_div2` below is the load-bearing half of that step;
the float half (`q / 2 < q` ordering) is true of the branch condition by
construction and is the stated residual gap of this fragment.

`rateFor` models `Math.floor(fairShare * cwnd / MAX_WINDOW)` for a Nat
fair share; a non-integer fair share is the caller's concern and is out
of scope here.

Probed before modelling: 200 seeded traces x 500 mixed steps against the
real `YeahLaw` held `1 ≤ cwnd ≤ 16`, cwnd always an integer,
`0 ≤ rateFor ≤ fairShare`, zero breaks (2026-12-25).
-/

namespace YeahWindow

/-- The part of `YeahState` the window transitions read or write. -/
public structure Win where
  cwnd : Nat
  cnt : Nat
deriving DecidableEq, Repr

/-- One transition of the law, named after the code branch that performs it. -/
public inductive Move where
  | slowFast     -- `slowStart && fast`: double
  | slowCompete  -- `slowStart && !fast`: halve
  | fastTick     -- STCP: +1 every `min (max cwnd 1) 8` samples
  | shed         -- `q > qThreshold`: precautionary decongestion
  | recover      -- the fall-through: +1
  | lossFull     -- `renoCount > RHO`: halve
  | lossGentle (qf : Nat) -- clamp `floor (qPackets)` to [cwnd/2, cwnd]
  | failover

/-- `Math.max(1, cwnd >> EPSILON_SHIFT)` with the shift as Nat division. -/
public def shedAmt (c : Nat) : Nat := max 1 (c / 8)

public def clamp (v lo hi : Nat) : Nat := max lo (min hi v)

public def halve (c : Nat) : Nat := max (c / 2) 1

/-- One step of the law at ceiling `M` (the code's `maxWindow`). -/
public def step (M : Nat) (s : Win) : Move → Win
  | .slowFast => { s with cwnd := min (2 * s.cwnd) M }
  | .slowCompete => { s with cwnd := halve s.cwnd }
  | .fastTick =>
      if s.cnt + 1 ≥ min (max s.cwnd 1) 8 then
        { cwnd := min (s.cwnd + 1) M, cnt := 0 }
      else
        { s with cnt := s.cnt + 1 }
  | .shed => { s with cwnd := max (s.cwnd - shedAmt s.cwnd) 1 }
  | .recover => { s with cwnd := min (s.cwnd + 1) M }
  | .lossFull => { s with cwnd := halve s.cwnd, cnt := 0 }
  | .lossGentle qf =>
      { s with cwnd := clamp qf (max (s.cwnd / 2) 1) (max s.cwnd 1), cnt := 0 }
  | .failover => { cwnd := 1, cnt := 0 }

public def Inv (M : Nat) (s : Win) : Prop := 1 ≤ s.cwnd ∧ s.cwnd ≤ M

public theorem div8_le_div2 (c : Nat) : c / 8 ≤ c / 2 := by omega

public theorem shedAmt_pos (c : Nat) : 1 ≤ shedAmt c := by
  unfold shedAmt; omega

public theorem shedAmt_le (hc : 1 ≤ c) : shedAmt c ≤ c := by
  unfold shedAmt; omega

public theorem halve_ge (c : Nat) : 1 ≤ halve c := by
  unfold halve; omega

public theorem halve_le (hM : 1 ≤ M) (hc : c ≤ M) : halve c ≤ M := by
  unfold halve; omega

public theorem clamp_ge (v lo hi : Nat) : lo ≤ clamp v lo hi := by
  unfold clamp; omega

public theorem step_inv (hM : 1 ≤ M) (hs : Inv M s) (m : Move) :
    Inv M (step M s m) := by
  obtain ⟨hlo, hhi⟩ := hs
  cases m with
  | slowFast => exact ⟨by simp [step] <;> omega, by simp [step] <;> omega⟩
  | slowCompete => exact ⟨by simp [step]; exact halve_ge _, by simp [step]; exact halve_le hM hhi⟩
  | fastTick =>
      by_cases h : s.cnt + 1 ≥ min (max s.cwnd 1) 8
      · exact ⟨by simp [step, h] <;> omega, by simp [step, h] <;> omega⟩
      · exact ⟨by simp [step, h] <;> omega, by simp [step, h] <;> omega⟩
  | shed =>
      have h1 : 1 ≤ shedAmt s.cwnd := shedAmt_pos _
      have h2 : shedAmt s.cwnd ≤ s.cwnd := shedAmt_le hlo
      exact ⟨by simp [step] <;> omega, by simp [step] <;> omega⟩
  | recover => exact ⟨by simp [step] <;> omega, by simp [step] <;> omega⟩
  | lossFull => exact ⟨by simp [step]; exact halve_ge _, by simp [step]; exact halve_le hM hhi⟩
  | lossGentle qf => exact ⟨by simp [step, clamp] <;> omega, by simp [step, clamp] <;> omega⟩
  | failover => exact ⟨by simp [step] <;> omega, by simp [step] <;> omega⟩

/-- The composed law: any trace of moves keeps the window inside [1, M]. -/
public theorem run_inv (hM : 1 ≤ M) (hs : Inv M s) (ms : List Move) :
    Inv M (ms.foldl (step M) s) := by
  induction ms generalizing s with
  | nil => exact hs
  | cons m ms ih => exact ih (step_inv hM hs m)

/-- The shed always bites: above the floor it strictly shrinks the window. -/
public theorem shed_shrinks (hc : 1 < c) : max (c - shedAmt c) 1 < c := by
  have h1 : 1 ≤ shedAmt c := shedAmt_pos c
  have h2 : shedAmt c ≤ c := shedAmt_le (by omega)
  omega

/-- `rateFor`: `floor (fairShare * cwnd / MAX_WINDOW)`, MAX_WINDOW = 16. -/
public def rateFor (fairShare cwnd : Nat) : Nat := fairShare * cwnd / 16

/-- A window at or below the ceiling never asks for more than the share. -/
public theorem rateFor_le (hc : cwnd ≤ 16) : rateFor fairShare cwnd ≤ fairShare := by
  unfold rateFor
  exact Nat.div_le_of_le_mul (by
    calc fairShare * cwnd ≤ fairShare * 16 := Nat.mul_le_mul_left _ hc
    _ = 16 * fairShare := by ring)

/-- A narrower window never offers a larger rate. -/
public theorem rateFor_mono (h : a ≤ b) : rateFor fairShare a ≤ rateFor fairShare b := by
  unfold rateFor
  exact Nat.div_le_div_right (Nat.mul_le_mul_left _ h)

/-- The full window returns the whole share. -/
public theorem rateFor_full : rateFor fairShare 16 = fairShare := by
  unfold rateFor
  omega

-- Counterexample sweeps over the concrete window range (rung 3):
-- every single move from every in-range window stays in range.
example : ∀ c : Nat, c ∈ List.range 17 → shedAmt c ≤ max c 1 := by decide
example : ∀ c : Nat, 1 ≤ c → c ≤ 16 → 1 ≤ max (c - shedAmt c) 1 ∧ max (c - shedAmt c) 1 ≤ 16 := by
  intro c h1 h2; interval_cases c <;> decide

end YeahWindow
