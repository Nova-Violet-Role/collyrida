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

end CaliberGovernedAdapter
