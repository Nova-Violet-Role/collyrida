module
public import Mathlib

/-!
Lean cover for the Caliber PROVIDER FACTORY (adapter/provider.ts).

The fork's loader finds the factory by NAME PREFIX and calls it with ONE object
(provider.ts:1902-1906). Two properties follow, and neither is about congestion:

* `pickFactory_mem` — the chosen export is one the module actually carries. The
  loader never invents an export, so a config naming this module cannot load a
  function that does not exist.
* `pickFactory_prefix` — the chosen name carries the `create` prefix the loader
  searches for, which is why exactly one such export must exist.

And one precedence law for the headers:

* `explicit_wins` — a caller's tin beats the binding's default. Getting this
  backwards would let a batch job's default silence a human turn.

Structural proofs over the full Mathlib import, per L4D-2.
-/

namespace CaliberProvider

/-- An exported name and whether it is callable. -/
public structure Export where
  /-- The exported identifier. -/
  name : String
  /-- Whether the export is a function. -/
  callable : Bool
  deriving DecidableEq, Repr

/-- The loader's rule: the first export whose name starts with `create`. -/
public def pickFactory : List Export → Option Export
  | [] => none
  | e :: rest => if e.name.startsWith "create" then some e else pickFactory rest

/-- The chosen export is a member of the module's exports. The loader never
invents an export the module does not carry. -/
public theorem pickFactory_mem : ∀ (es : List Export) (e : Export),
    pickFactory es = some e → e ∈ es
  | [], _, h => by simp [pickFactory] at h
  | x :: rest, e, h => by
      unfold pickFactory at h
      split at h
      · rename_i hpre
        simp only [Option.some.injEq] at h
        subst h
        exact List.Mem.head _
      · rename_i hpre
        exact List.Mem.tail _ (pickFactory_mem rest e h)

/-- The chosen name carries the prefix the loader searches for. -/
public theorem pickFactory_prefix : ∀ (es : List Export) (e : Export),
    pickFactory es = some e → e.name.startsWith "create" = true
  | [], _, h => by simp [pickFactory] at h
  | x :: rest, e, h => by
      unfold pickFactory at h
      split at h
      · rename_i hpre
        simp only [Option.some.injEq] at h
        subst h
        exact hpre
      · rename_i hpre
        exact pickFactory_prefix rest e h

/-- When the head of the export list carries the prefix, it is chosen: export
order decides, which is why a second `create*` would be shadowed silently. -/
public theorem head_wins (e : Export) (rest : List Export) (h : e.name.startsWith "create" = true) :
    pickFactory (e :: rest) = some e := by
  unfold pickFactory
  rw [if_pos h]

/-- A module with no `create*` export yields nothing, so the loader would receive
`undefined`. This is the law that makes "export a create-star" mandatory. -/
public theorem no_prefix_no_factory : ∀ (es : List Export),
    (∀ e, e ∈ es → e.name.startsWith "create" = false) → pickFactory es = none
  | [], _ => rfl
  | x :: rest, h => by
      unfold pickFactory
      rw [if_neg]
      · exact no_prefix_no_factory rest (fun e he => h e (List.Mem.tail _ he))
      · intro hpre
        have := h x (List.Mem.head _)
        rw [hpre] at this
        exact Bool.noConfusion this

/-! ## Header precedence -/

/-- A caller's explicit value, or the default when absent. -/
public def choose (explicit : Option Nat) (dflt : Nat) : Nat :=
  match explicit with
  | some v => v
  | none => dflt

/-- An explicit value always wins: the binding never overrides a caller. -/
public theorem explicit_wins (v d : Nat) : choose (some v) d = v := by simp [choose]

/-- An absent value takes the default. -/
public theorem absent_takes_default (d : Nat) : choose none d = d := by simp [choose]

/-- The choice is always defined: there is no third outcome where neither the
caller's value nor the default applies. -/
public theorem choose_total (e : Option Nat) (d : Nat) : choose e d = e.getD d := by
  unfold choose
  cases e <;> rfl

end CaliberProvider
