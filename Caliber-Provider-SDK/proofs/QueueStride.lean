module
public import Mathlib
public import BucketShare

-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/-!
# The departure queue, stride scheduling, and the cluster ceiling
# (new formalisation, fragment 4)

Modelled from `src/caliber/adapter/caliber-adapter.ts` (`FlowQueue`),
`src/caliber/cake.ts` (`StrideScheduler`), and
`src/caliber/cluster.ts`, read whole on 2026-12-25. Written from the
TypeScript, not from the previous Lean cover.

## Scope

In: the queue's slot rule and what it buys (each departure strictly
after the previous at positive delay; k queued sends spend at least
the sum of their delays where concurrency spends one); the stride
arithmetic (divisor floored at one, stride antitonic in weight,
re-base laws, virtual time monotone); the cluster's combined delay
(neither verdict dropped below the cap) and the static split bound,
reusing fragment 2's `shares_sum_le_pool`.
Out: the queue's asynchrony (the slot claim is synchronous in the
code, which is the part the arithmetic depends on), tie-breaking
among equal passes, and per-scope governor internals (fragments 1–3).

Counterexample found by the probe before modelling, fixed in the code
first (2026-12-25): `Cluster.split(60000, [100, -50])` returned
`[120000, -60000]` — a slice twice the whole budget — because `split`
never clamped its weights. The code now clamps as `weightOf` does;
the model below is over natural weights, which is what the clamp
delivers. A declared weight above the stride unit makes the stride
zero in the code; `stride_pos` therefore carries its hypothesis
openly rather than hiding it.

Probed before modelling: queue slots at fixed delay departed at
1100, 1200, 1300, 1400, 1500 with flows independent; 162 stride turns
split exactly 100/50/12 by weight; cluster delay never exceeded the
cap over 500 seeded charges (2026-12-25).
-/

namespace QueueStride

/-! ## The departure queue -/

/-- One slot claim: `max(now, next) + delay`. -/
public def slot (now next delay : Nat) : Nat := max now next + delay

public theorem slot_ge_next : next ≤ slot now next delay := by
  unfold slot
  omega

public theorem slot_ge_now : now + delay ≤ slot now next delay := by
  unfold slot
  omega

/-- With a positive delay every send departs strictly after the one before. -/
public theorem slot_strict (hd : 0 < delay) : next < slot now next delay := by
  unfold slot
  omega

/-- k queued sends spend at least the sum of their delays: the fold of
slot claims from any starting point grows by at least each delay. -/
public theorem fold_slot_ge (t0 : Nat) (ds : List Nat) (init : Nat) :
    init + ds.sum ≤ ds.foldl (fun acc d => slot t0 acc d) init := by
  induction ds generalizing init with
  | nil => simp
  | cons d ds ih =>
      simp only [List.foldl_cons, List.sum_cons]
      have h := ih (init := slot t0 init d)
      have hslot : init + d ≤ slot t0 init d := by
        unfold slot
        omega
      omega

/-! ## Stride scheduling -/

/-- `floor(unit / max(1, weight))`: the pass advance for one turn. -/
public def strideOf (unit w : Nat) : Nat := unit / max 1 w

public theorem stride_pos (hw : w ≤ unit) (hu : 0 < unit) : 0 < strideOf unit w := by
  unfold strideOf
  apply Nat.div_pos _ (by omega)
  omega

/-- A heavier class advances less per turn, so it is served more often. -/
public theorem stride_antitone (h : a ≤ b) : strideOf unit b ≤ strideOf unit a := by
  unfold strideOf
  apply Nat.div_le_div_left _ (by omega)
  omega

/-- The idle re-base: `max(pass, vtime)`. -/
public def rebase (p vt : Nat) : Nat := max p vt

public theorem rebase_ge_vtime : vt ≤ rebase p vt := le_max_right _ _

public theorem rebase_ge_pass : p ≤ rebase p vt := le_max_left _ _

/-- A class already ahead of virtual time is left where it is. -/
public theorem rebase_leaves_ahead (h : vt ≤ p) : rebase p vt = p :=
  max_eq_left h

/-- A stale class is lifted exactly to virtual time — it owes nothing
for its absence and so cannot burst on return. -/
public theorem rebase_lifts_stale (h : p ≤ vt) : rebase p vt = vt :=
  max_eq_right h

/-- Virtual time never goes backwards: it is a running maximum. -/
public theorem vtime_mono (vt p : Nat) : vt ≤ max vt p := le_max_left _ _

/-! ## The cluster ceiling -/

/-- The combined delay: the larger of the two verdicts, capped. -/
public def clusterDelay (scope root : Nat) : Nat := min 10000 (max scope root)

public theorem clusterDelay_le : clusterDelay scope root ≤ 10000 :=
  min_le_left _ _

/-- Neither verdict is dropped: each survives up to the cap. -/
public theorem clusterDelay_ge_root : min root 10000 ≤ clusterDelay scope root := by
  unfold clusterDelay
  omega

public theorem clusterDelay_ge_scope : min scope 10000 ≤ clusterDelay scope root := by
  unfold clusterDelay
  omega

/-- The static split never sums past the global budget — fragment 2's
bound with the pool renamed. -/
public theorem split_sum_le_global (global : Nat) (ws : List Nat) :
    (ws.map (fun w => BucketShare.shareOf global w ws.sum)).sum ≤ global :=
  BucketShare.shares_sum_le_pool ws

/-- And no single slice exceeds the whole. -/
public theorem split_le_global (global : Nat) (ws : List Nat) (hw : w ∈ ws) :
    BucketShare.shareOf global w ws.sum ≤ global := by
  apply BucketShare.shareOf_le_pool
  obtain ⟨s, t, rfl⟩ := List.append_of_mem hw
  simp only [List.sum_append, List.sum_cons]
  omega

-- Counterexample checks (rung 3), including the split case the probe broke:
example : ([100, 50, 12].map (fun w => BucketShare.shareOf 60000 w [100, 50, 12].sum)).sum
    ≤ 60000 := split_sum_le_global 60000 [100, 50, 12]
example : slot 1000 1500 100 = 1600 := by decide
example : strideOf 1200 100 ≤ strideOf 1200 12 := by decide

end QueueStride
