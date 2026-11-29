module
public import Mathlib

/-!
Lean cover for the Caliber REPORT (src/caliber/report.ts).

A report that lies is worse than no report: an operator who cannot trust the view
cannot run a fleet. The safety property is therefore not about congestion at all,
it is about honesty — every scope in the report came from a source that actually
holds scopes, and an absent source contributes NOTHING rather than a zero that
looks like data.

`report_mem` is the honesty law. `no_source_no_rows` is the emptiness law: with no
cluster and no pool, the report has no rows. `absent_is_not_zero` records the
distinction a `null` field carries and a `0` field would destroy.

The file imports the whole Mathlib library, per L4D-2: the full battery is the
default, and narrowing a proof to avoid a dependency is a defect, not a virtue.
-/

namespace CaliberReport

/-- What a layer contributes: the scopes it knows about. -/
public abbrev Source := List Nat

/-- The report's scope list: the cluster's scopes when there is a cluster,
otherwise the pool's. Never a union, because the cluster is the authority on
which scopes the fleet has charged. -/
public def reportScopes (cluster : Option Source) (pool : Option Source) : Source :=
  match cluster with
  | some c => c
  | none =>
      match pool with
      | some p => p
      | none => []

/-- Honesty: every scope in the report is one a source holds. The report never
invents a scope, so an operator acting on it acts on something real. -/
public theorem report_mem (cluster : Option Source) (pool : Option Source) (s : Nat)
    (h : s ∈ reportScopes cluster pool) :
    (∃ c, cluster = some c ∧ s ∈ c) ∨ (∃ p, pool = some p ∧ s ∈ p) := by
  cases cluster with
  | some c => exact Or.inl ⟨c, rfl, h⟩
  | none =>
      cases pool with
      | some p => exact Or.inr ⟨p, rfl, h⟩
      | none => exact absurd h (List.not_mem_nil)

/-- With no source at all the report has no rows. Absence yields emptiness, not a
placeholder row. -/
public theorem no_source_no_rows (s : Nat) : s ∉ reportScopes none none := by
  unfold reportScopes
  exact List.not_mem_nil

/-- The report with no sources is exactly the empty list. -/
public theorem empty_report : reportScopes none none = [] := by simp [reportScopes]

/-- The cluster is the authority when it exists: the pool's list does not add
rows the cluster has not charged. -/
public theorem cluster_authoritative (c p : Source) : reportScopes (some c) (some p) = c := by simp [reportScopes]

/-- Absent data is `none`, never `some 0`. A zero would be indistinguishable from
a measured zero, and an operator would act on it. -/
public def absentField : Option Nat := none

public theorem absent_is_not_zero : absentField ≠ some 0 := by
  unfold absentField
  simp

/-- A present field is a measurement: `some n` is never silence. -/
public theorem present_is_some (n : Nat) : (some n : Option Nat) ≠ none := by
  simp

/-- The report's rows are exactly its scopes: no row is added for a scope that
was not reported, and no reported scope loses its row. This is the counting law
an exporter depends on. -/
public def rowCount (cluster : Option Source) (pool : Option Source) : Nat :=
  (reportScopes cluster pool).length

public theorem row_count_empty : rowCount none none = 0 := by simp [rowCount, reportScopes]

public theorem row_count_of_cluster (c p : Source) : rowCount (some c) (some p) = c.length := by simp [rowCount, reportScopes]

end CaliberReport
