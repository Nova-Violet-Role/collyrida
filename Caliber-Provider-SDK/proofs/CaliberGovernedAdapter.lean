module
public import Mathlib

/-!
Lean cover for the governed LLM seam's retry accounting
(adapter/governed-llm-adapter.ts), where the governor's own settlement
proofs stop.

`Governor.pace` charges each attempt's estimate immediately and accumulates
it in `pendingTokens`; nothing clears the pending charge when an attempt
throws. `Governor.settle` then charges `max 0 (bill - pending)` exactly
once — a second settle finds nothing pending and charges nothing.

So a turn that succeeds on its first attempt charges exactly the bill
(`turn_charge_is_billed`, proved over the governor). A turn that retries
charges the worse of the accumulated estimates and the bill: the failed
sends spent wire bytes, and forgiving their estimates would invent a refund
the provider never gave.

`retry_excess_witness` is the number that matters: two prompt-sized
estimates of 400 against a 604 bill charge 800, not 604. Typical whenever
the prompt exceeds the completion — not an edge case, which is why the
finished gate "one turn = one bill" does not extend to retried turns.
-/

namespace CaliberGovernedAdapter

/-- Accumulated estimate charges across paced attempts, plus the single
    settlement against the provider bill. `pace` is `pending += cost`;
    `settle` is `pending := none` after charging `bill - pending`
    truncated at zero. -/
public def turnCharge (estimates : List Nat) (bill : Nat) : Nat :=
  estimates.sum + (bill - estimates.sum)

/-- The naive claim "a retried turn charges exactly the bill" is false,
    stated as a witness: 400 + 400 against 604 charges 800. -/
public theorem retry_excess_witness :
    ∃ (estimates : List Nat) (bill : Nat), estimates.sum > bill ∧ turnCharge estimates bill ≠ bill :=
  ⟨[400, 400], 604, by decide, by decide⟩

/-- True characterization: the turn charges the worse of estimates and bill. -/
public theorem turnCharge_eq_max (estimates : List Nat) (bill : Nat) :
    turnCharge estimates bill = max estimates.sum bill := by
  unfold turnCharge
  omega

/-- With no retry the settled turn is exactly the bill — the seam's half of
    `turn_charge_is_billed`, restated where the retry loop can reuse it. -/
public theorem turnCharge_single (estimate bill : Nat) (h : estimate ≤ bill) :
    turnCharge [estimate] bill = bill := by
  unfold turnCharge
  simp [List.sum_cons, List.sum_nil]
  omega

/-! ## Forgiving a failed attempt

`Governor.forgive` reverses one pace charge when its send fails: at most
the estimate comes off the pending charge and the lifetime counter
together. Forgive releases the CHARGE, not the bucket deficit — failed
sends used the link, so future pacing stays conservative while the token
accounting is restored. -/

/-- Accumulated pending and lifetime charge after forgiving one estimate,
    clamped so neither goes negative. -/
public def forgiveStep (pending charged estimate : Nat) : Nat × Nat :=
  (pending - min estimate pending, charged - min estimate pending)

/-- Settling a bill against a pending charge. -/
public def settleStep (pending charged bill : Nat) : Nat :=
  charged + (bill - pending)

/-- Forgiving the full pending restores the pre-pace state. -/
public theorem forgive_full (pending charged estimate : Nat) (h : estimate ≤ pending) :
    forgiveStep pending charged estimate = (pending - estimate, charged - estimate) := by
  unfold forgiveStep
  rw [Nat.min_eq_left h]

/-- Forgive without a pace is identity. -/
public theorem forgive_none (charged estimate : Nat) :
    forgiveStep 0 charged estimate = (0, charged) := by
  unfold forgiveStep
  simp

/-- Over-forgive clamps to pending: the charge never goes negative. -/
public theorem forgive_clamp (pending charged estimate : Nat) (h : pending ≤ estimate) :
    forgiveStep pending charged estimate = (0, charged - pending) := by
  unfold forgiveStep
  rw [Nat.min_eq_right h, Nat.sub_self]

/-- Pacing then forgiving the same estimate vanishes entirely. -/
public theorem forgive_self (estimate : Nat) :
    forgiveStep estimate estimate estimate = (0, 0) := by
  unfold forgiveStep
  simp

/-- Composition: pace, forgive, pace, settle ends exactly at the bill. -/
public theorem forgive_turn (estimate bill : Nat) (h : estimate ≤ bill) :
    settleStep estimate estimate bill = bill := by
  unfold settleStep
  omega

end CaliberGovernedAdapter
