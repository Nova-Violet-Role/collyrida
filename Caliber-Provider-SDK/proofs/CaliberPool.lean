module
public import Mathlib

noncomputable section

/-!
Lean cover for the Caliber POOL: failover routing (src/caliber/pool.ts).

The YeAH law knows how to collapse its window on a failure (`onFailover`). What
it cannot do is decide WHERE the next request goes. That is routing, and the
safety property is not about congestion — it is about never running out of
places to send.

Two properties matter:

* `pick_mem` — the chosen endpoint is one of the pool's. Routing never invents
  an endpoint that does not exist.
* `pick_exists` — a non-empty pool ALWAYS yields an endpoint. A pool that
  demotes eagerly is worse than no pool: it converts one endpoint's bad day into
  a total outage.

This file imports `Init.Omega` only. The properties are structural, and pulling
the whole Mathlib graph for them invites the artifact-read failures that cost
this session so much time.
-/

namespace CaliberPool

/-- An endpoint's health as the pool tracks it. -/
public structure Endpoint where
  /-- The endpoint's identity. -/
  id : Nat
  /-- Failures since the last success. -/
  failures : Nat
  /-- Whether the pool has demoted it. -/
  demoted : Bool
  deriving DecidableEq, Repr

/-- Routing picks the endpoint with the fewest failures. Ties keep list order,
so the choice is deterministic. -/
public def pickFrom : List Endpoint → Option Endpoint
  | [] => none
  | e :: rest =>
      match pickFrom rest with
      | none => some e
      | some best => some (if e.failures ≤ best.failures then e else best)

/-- The candidate set: non-demoted endpoints. -/
public def candidates (es : List Endpoint) : List Endpoint := es.filter (fun e => !e.demoted)

/-- The pool's routing decision: healthy endpoints if any, otherwise all of them
— because refusing to route is worse than routing to a degraded endpoint. -/
public def pick (es : List Endpoint) : Option Endpoint :=
  if (candidates es).isEmpty then pickFrom es else pickFrom (candidates es)

/-! ## Routing never invents an endpoint -/

public theorem pickFrom_mem : ∀ (es : List Endpoint) (e : Endpoint),
    pickFrom es = some e → e ∈ es
  | [], _, h => by simp [pickFrom] at h
  | x :: rest, e, h => by
      unfold pickFrom at h
      split at h
      · rename_i hnone
        simp only [Option.some.injEq] at h
        subst h
        exact List.Mem.head _
      · rename_i best hsome
        split at h
        · simp only [Option.some.injEq] at h
          subst h
          exact List.Mem.head _
        · simp only [Option.some.injEq] at h
          subst h
          exact List.Mem.tail _ (pickFrom_mem rest best hsome)

public theorem mem_of_mem_filter {es : List Endpoint} {e : Endpoint} {p : Endpoint → Bool}
    (h : e ∈ es.filter p) : e ∈ es := by
  induction es with
  | nil => simp at h
  | cons x xs ih =>
      by_cases hx : p x
      · rw [List.filter_cons_of_pos hx] at h
        cases List.mem_cons.mp h with
        | inl he => cases he; exact List.Mem.head _
        | inr hr => exact List.Mem.tail _ (ih hr)
      · rw [List.filter_cons_of_neg hx] at h
        exact List.Mem.tail _ (ih h)

public theorem pick_mem (es : List Endpoint) (e : Endpoint) (h : pick es = some e) : e ∈ es := by
  unfold pick at h
  split at h
  · exact pickFrom_mem es e h
  · rename_i hne
    exact mem_of_mem_filter (pickFrom_mem _ e h)

/-! ## Routing never runs out of places to send -/

public theorem pickFrom_exists : ∀ (es : List Endpoint), es ≠ [] → (pickFrom es).isSome
  | [], h => by simp at h
  | e :: rest, _ => by
      unfold pickFrom
      split
      · simp
      · simp

public theorem ne_nil_of_not_isEmpty {α : Type} {l : List α} (h : ¬ l.isEmpty) : l ≠ [] := by
  intro hl
  subst hl
  simp at h

public theorem pick_exists (e : Endpoint) (es : List Endpoint) : (pick (e :: es)).isSome := by
  unfold pick
  split
  · exact pickFrom_exists (e :: es) (by simp)
  · rename_i hne
    exact pickFrom_exists _ (ne_nil_of_not_isEmpty hne)

/-- The last healthy endpoint is never demoted away: the pool still routes to it.
This is the anti-outage guard. -/
public theorem last_healthy_survives (e : Endpoint) : (pick [e]).isSome :=
  pick_exists e []

/-! ## Demotion is bounded and recoverable -/

/-- A success resets the failure count and clears the demotion. -/
public def onSuccess (e : Endpoint) : Endpoint := { e with failures := 0, demoted := false }

public theorem onSuccess_clears (e : Endpoint) : (onSuccess e).failures = 0 := by simp [onSuccess]

public theorem onSuccess_undemotes (e : Endpoint) : (onSuccess e).demoted = false := by simp [onSuccess]

/-- A loss increments the count. -/
public def onLoss (e : Endpoint) : Endpoint := { e with failures := e.failures + 1 }

public theorem onLoss_increments (e : Endpoint) : (onLoss e).failures = e.failures + 1 := by simp [onLoss]

/-- Demotion happens exactly at the threshold, never before: a single failure
must not remove an endpoint from service. -/
public def shouldDemote (e : Endpoint) (threshold : Nat) : Bool :=
  decide (threshold ≤ e.failures + 1)

public theorem no_demote_below_threshold (e : Endpoint) (threshold : Nat)
    (h : e.failures + 1 < threshold) : shouldDemote e threshold = false := by
  unfold shouldDemote
  exact decide_eq_false (Nat.not_le.mpr h)

public theorem demote_at_threshold (e : Endpoint) (threshold : Nat)
    (h : threshold ≤ e.failures + 1) : shouldDemote e threshold = true := by
  unfold shouldDemote
  exact decide_eq_true h

/-- A threshold of zero demotes on the very first loss, which is why the pool's
configuration must never be zero. Stated so the guard has a reason. -/
public theorem threshold_zero_demotes_always (e : Endpoint) : shouldDemote e 0 = true := by
  unfold shouldDemote
  exact decide_eq_true (Nat.zero_le _)

/-! ## The last healthy endpoint is never demoted

`pool.ts` v0.0.0 computed `wouldEmpty` and then demoted exactly then — the
guard that was meant to refuse the demotion forced it. On a one-endpoint pool
at its threshold the endpoint ends `demoted = true` and `state().healthy` is
empty; only `pick`'s whole-pool fallback keeps traffic moving. `demoteGuard`
below is the guard the comment promised, and `guard_fixed_never_empties` is
the property `last_healthy_survives` actually wanted. The guard is stated on
the healthy count, which is the number the TypeScript computes from its
cooldown-aware healthy set; the model has no clock, so "healthy" here is
`demoted = false`, and the cooldown return is proved by test, not here.
-/

/-- The endpoints still in service. In this clock-free model that is exactly
the candidate set `pick` already uses. -/
public abbrev healthy (es : List Endpoint) : List Endpoint := candidates es

/-- Can the failing endpoint be demoted? Only when the threshold is reached
and at least one other endpoint stays healthy. `min 1` is the same clamp the
TypeScript constructor applies (`Math.max(1, failuresToDemote)`), so a zero
threshold can never reach `threshold_zero_demotes_always` in production. -/
public def demoteGuard (healthyCount failures threshold : Nat) : Bool :=
  decide (2 ≤ healthyCount ∧ Nat.max 1 threshold ≤ failures + 1)

public theorem guard_never_last (healthyCount failures threshold : Nat)
    (h : healthyCount ≤ 1) : demoteGuard healthyCount failures threshold = false := by
  unfold demoteGuard
  exact decide_eq_false (by omega)

public theorem guard_allows (healthyCount failures threshold : Nat)
    (hcount : 2 ≤ healthyCount) (hreach : Nat.max 1 threshold ≤ failures + 1) :
    demoteGuard healthyCount failures threshold = true := by
  unfold demoteGuard
  exact decide_eq_true ⟨hcount, hreach⟩

/-- Applying one loss: the failure count rises either way; the demotion is
written only when the guard allows it. An endpoint already demoted keeps its
demotion — the guard refuses new demotions, it never undemotes. -/
public def applyLoss (es : List Endpoint) (threshold : Nat) (e : Endpoint) : Endpoint :=
  { e with
    failures := e.failures + 1
    demoted := e.demoted || demoteGuard (healthy es).length e.failures threshold }

/-- The shipped bug as a one-line function, kept so the counterexample keeps
executing: on the last healthy endpoint the old ternary forced the demotion
the guard exists to refuse. -/
public def applyLossBuggy (healthyCount failures threshold : Nat) (demoted : Bool) : Bool :=
  let reached := decide (threshold ≤ failures + 1)
  let wouldEmpty := reached && decide (healthyCount ≤ 1)
  if wouldEmpty then true else demoted || reached

/-- One endpoint, threshold reached: the shipped form demotes it. -/
example : applyLossBuggy 1 0 1 false = true := rfl

/-- The fixed guard refuses exactly there. -/
example : demoteGuard 1 0 1 = false := rfl

/-- The failure count always rises, demotion or not — the observation
`state()` reports is kept honest even when the demotion is refused. -/
public theorem applyLoss_counts (es : List Endpoint) (threshold : Nat) (e : Endpoint) :
    (applyLoss es threshold e).failures = e.failures + 1 := by simp [applyLoss]

/-- The guard never undemotes: a demoted endpoint stays demoted through any
later failure until a success clears it. -/
public theorem applyLoss_keeps_demoted (es : List Endpoint) (threshold : Nat) (e : Endpoint)
    (h : e.demoted = true) : (applyLoss es threshold e).demoted = true := by
  unfold applyLoss
  simp [h]

/-- One loss can remove at most one healthy endpoint — the failing one.
Stated on the count the TypeScript guard reads. -/
public theorem guard_demotes_at_most_one (healthyCount failures threshold : Nat) :
    healthyCount - (if demoteGuard healthyCount failures threshold then 1 else 0)
      ≥ healthyCount - 1 := by
  by_cases h : demoteGuard healthyCount failures threshold <;> simp [h] <;> omega

/-- The fixed law: a non-empty pool never loses its last healthy endpoint to
one loss. Either the guard refuses and everyone stays, or it allows and at
least two were healthy, so at least one remains. -/
public theorem guard_fixed_never_empties (healthyCount failures threshold : Nat)
    (h : 1 ≤ healthyCount) :
    1 ≤ healthyCount - (if demoteGuard healthyCount failures threshold then 1 else 0) := by
  by_cases hg : demoteGuard healthyCount failures threshold
  · have h2 : 2 ≤ healthyCount := by
      unfold demoteGuard at hg
      exact (of_decide_eq_true hg).1
    simp [hg]
    omega
  · simp [hg]
    omega

end CaliberPool
