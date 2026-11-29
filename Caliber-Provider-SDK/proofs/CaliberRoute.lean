module
public import Init.Omega
public import CaliberPool

/-!
Lean cover for ROUTE: the user chooses which endpoint carries a flow.

`CaliberPool.lean` proves the pool's safety: `pick_mem` (the chosen endpoint is
one of the pool's) and `pick_exists` (a non-empty pool always yields one). Those
must survive a user preference, and this file proves they do.

The rule is narrow, and the narrowness is the point:

  * a preference is a TIE-BREAK inside the healthy set, never an override of
    demotion. The user chooses which of their working endpoints carries a flow;
    the pool keeps deciding what is working;
  * a preference the pool cannot honour is ignored, not an error — the pool's law
    is "always yield a place to send", and a typo must not break it.

This file imports `Init.Omega` only, matching `CaliberPool.lean`: the properties
are structural, and pulling the whole Mathlib graph for them invites the
artifact-read failures that have already cost this session time.
-/

namespace CaliberRoute

/-- The candidate list a route chooses from: the preferred endpoint when it is
    healthy, otherwise the healthy set. `EndpointPool.pick` then takes its head. -/
public def candidates (healthy : List String) (pref : Option String) : List String :=
  match pref with
  | some p => if p ∈ healthy then [p] else healthy
  | none => healthy

/-- The route: the head of the candidate list, falling back to the whole pool
    when the healthy set is empty. -/
public def route (pool healthy : List String) (pref : Option String) : Option String :=
  if (candidates healthy pref).isEmpty then pool.head? else (candidates healthy pref).head?

/-- The head of a list is a member of it. Proved here because this file imports
    `Init.Omega` only, and `List.head?_mem` lives in Mathlib. -/
public theorem head?_mem {α : Type} : ∀ (l : List α) {a : α}, l.head? = some a → a ∈ l
  | [], a, h => by simp at h
  | b :: _, a, h => by
      simp only [List.head?_cons, Option.some.injEq] at h
      rw [h]
      exact List.mem_cons_self

/-- A non-empty list has a head. Same reason as `head?_mem`. -/
public theorem head?_isSome {α : Type} : ∀ (l : List α), l ≠ [] → l.head?.isSome
  | [], h => by simp at h
  | _ :: _, _ => rfl

/-- Every candidate is a healthy endpoint, and the healthy set is inside the pool. -/
public theorem candidates_mem (healthy : List String) (pref : Option String) :
    ∀ x ∈ candidates healthy pref, x ∈ healthy := by
  intro x hx
  unfold candidates at hx
  split at hx
  · rename_i p hp
    split at hx
    · rename_i hmem
      simp only [List.mem_singleton] at hx
      rw [hx]
      exact hmem
    · exact hx
  · exact hx

/-- A preference for a healthy endpoint is taken. -/
public theorem route_honours_healthy (pool healthy : List String) (p : String)
    (hmem : p ∈ healthy) : route pool healthy (some p) = some p := by
  unfold route candidates
  simp [hmem]

/-- A preference for an endpoint that is NOT healthy is not taken: a preference
    cannot undo a demotion. -/
public theorem route_ignores_demoted (pool healthy : List String) (p : String)
    (hnot : p ∉ healthy) : route pool healthy (some p) = route pool healthy none := by
  unfold route candidates
  simp [hnot]

/-- With no preference the declared rule decides, exactly as before. -/
public theorem route_no_pref (pool healthy : List String) :
    route pool healthy none = (if healthy.isEmpty then pool.head? else healthy.head?) := by
  unfold route candidates
  rfl

/-- The routed endpoint is always one of the pool's. `pick_mem` survives the
    preference. -/
public theorem route_mem (pool healthy : List String) (pref : Option String)
    (hsub : ∀ x ∈ healthy, x ∈ pool) :
    ∀ x, route pool healthy pref = some x → x ∈ pool := by
  intro x hx
  unfold route at hx
  by_cases hemp : (candidates healthy pref).isEmpty
  · rw [if_pos hemp] at hx
    exact head?_mem _ hx
  · rw [if_neg hemp] at hx
    have hmem : x ∈ candidates healthy pref := head?_mem _ hx
    exact hsub x (candidates_mem healthy pref x hmem)

/-- A non-empty pool always yields an endpoint. `pick_exists` survives the
    preference. -/
public theorem route_exists (pool healthy : List String) (pref : Option String)
    (hpool : pool ≠ []) : (route pool healthy pref).isSome := by
  unfold route
  by_cases hemp : (candidates healthy pref).isEmpty
  · rw [if_pos hemp]
    cases pool with
    | nil => exact absurd rfl hpool
    | cons h t => exact head?_isSome _ ‹_›
  · rw [if_neg hemp]
    have hne : (candidates healthy pref) ≠ [] := by simpa using hemp
    exact head?_isSome _ hne

/-- A preference honoured among the healthy can never reach outside the pool. -/
public theorem route_honoured_mem (pool healthy : List String) (p : String)
    (hsub : ∀ x ∈ healthy, x ∈ pool) (hmem : p ∈ healthy) : p ∈ pool :=
  hsub p hmem

end CaliberRoute
