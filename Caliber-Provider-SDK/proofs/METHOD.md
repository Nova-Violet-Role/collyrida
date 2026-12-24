# How these proofs were obtained

The method, in the order it was actually applied. It matters more than the
theorems, because the theorems are only as good as the model they describe.

## 1. Read the code whole, then list the claims it makes in prose

Every module was read end to end. Then each sentence in a doc comment that
asserted a property was written down as a claim: "the window never leaves
[1, 16]", "the pace is capped", "a quiet flow gives its share back", "this
never touches the output caps". Those sentences are the proof obligations. A
claim in a comment is exactly what this work exists to replace.

## 2. Model the integer truth, not the real ideal

The first model was wrong and the wrongness was instructive. It described the
precautionary shed as `cwnd - cwnd/8`, the arithmetic the comment implies. The
code is `s.cwnd >> 3`, which is floor division and is **zero for every window
below 8**. On a window that spans 1..16 rather than a packet count in the
hundreds, the shift and the division are different functions over most of the
range. The bound theorems were still true. An upper-bound argument does not
care. But they described a function the code does not run.

Rule taken: model the operation the language actually performs. `>>` is
division only when the operand is large.

## 3. Prove the pieces, then prove the composition

Pieces first (`Caliber.lean`, `CaliberActuator.lean`): the window transitions,
the CoDel rule, `rateFor`, the shed, `fairShare` for one flow. Each is small and
each closes quickly.

Then the composition (`CaliberGovernor.lean`), because that is where the defects
were. The bucket has a recurrence; the fair share has a partition law; the delay
combines two signals. None of those exist in any single function, and all three
turned out to be wrong or unproven.

Rule taken: a proven function is not a proven system.

## 4. Hunt the counterexample before attempting the proof

`#eval` sweeps and hand arithmetic before tactics. A concrete counterexample is
worth more than a proof attempt, because it becomes a failing test. Two of the
three defects were found this way:

- a share that floors to zero tokens per minute leaves the bucket unable to
  refill, so the deficit rule reports nothing and the flow is unlimited;
- the shed above is zero below the divisor, so a congested sample spends a
  congestion signal and removes nothing.

Both were turned into failing tests in TypeScript before any fix, and the tests
failed for the stated reason rather than for a typo.

## 5. Prove, then port back. Always

Every proof that succeeded produced a change in the shipped TypeScript, and the
change was shown as a diff. Where a proof revealed a state bound, the state
bound went into the code, not just into the write-up:

- `deficit_le_cap` became a floor on the bucket balance, derived from the pace
  cap rather than from a new constant;
- `share_sum_le_pool` became a sweep test over every flow mix;
- the permissive fallback in `shareOf` was removed once the partition law made
  it visibly wrong.

Rule taken: a proof that stops at the model is a description, not a repair.

## 6. The fix can be the defect

The debt floor exists because the *previous* fix was wrong. Flooring the rate at
one token per minute stopped a silent-unlimited flow and created a
silent-permanently-throttled one: the negative balance that provides the
backpressure was unbounded, so a burst left a debt the rate could never repay. A
probe simulating 1000 minutes surfaced it; no unit test would have.

Rule taken: after fixing a silent failure, look for the silent failure the fix
introduced. Measure over a horizon long enough for the pathology to appear.

## 7. Verify the instrument before trusting the verdict

Three separate instrument failures cost more time than the proofs:

- `lake build` printed "Nothing to build" because the lakefile declared no
  library. The theorems had never been compiled. A build that reports nothing is
  not a pass.
- `defaultTargets` placed below a `[[lean_lib]]` header in TOML belongs to that
  table, so the target was silently a library field and the build stayed empty.
- Parallel Lean processes on this machine fail as a read error naming a
  *different* module on each run, and at worst crash with `0xC0000409`. Every
  named file existed with a real size and every root built alone with exit 0.
  Building serially fixes it.

Rule taken: when a failure moves between runs, suspect the instrument, not the
subject. Check the named artifact directly before concluding it is missing.

## 8. Read the axioms, not just the exit code

`lake build` succeeding means the file elaborated. It does not mean the proofs
are clean. `#print axioms` on every theorem is the actual check: the accepted
base is `propext`, `Classical.choice` and `Quot.sound`. Any `sorryAx` or
custom axiom in the output means the proof is not a proof.

## Reproducing

```bash
# requires elan; the toolchain is pinned in lean-toolchain
lake exe cache get          # fetch Mathlib artifacts once
LAKE_JOBS=1 lake build      # serial: parallel Lean is unstable on Windows here
lake env lean AxiomAudit.lean   # optional: print the axiom base per theorem
```

`AxiomAudit.lean` in the parent project prints the axiom base for every theorem
in every cover root. 43 roots, last measured 2026-12-20. Its output is the
receipt.
