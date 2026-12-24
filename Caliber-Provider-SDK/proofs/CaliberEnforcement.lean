module

public import CaliberPermissions

namespace CaliberEnforcement

open CaliberPermissions

/-- Middleware outcomes. -/
public inductive MOutcome where
  | cont
  | blk
deriving DecidableEq

/-- Decisions map to outcomes: only allow continues. -/
public def decideOutcome : Decision → MOutcome
  | .allow => .cont
  | .deny => .blk
  | .ask => .blk

public theorem outcome_allow :
    decideOutcome .allow = .cont := by
  rfl

public theorem outcome_deny :
    decideOutcome .deny = .blk := by
  rfl

public theorem outcome_ask :
    decideOutcome .ask = .blk := by
  rfl

public theorem only_allow_continues (d : Decision) :
    decideOutcome d = .cont → d = .allow := by
  intro h
  cases d <;> simp_all [decideOutcome]

/-- Whitelist outcomes over opaque names. Absent means no constraint. -/
public def wlOutcome
    : Option (List Nat) → Nat → MOutcome
  | none, _ => .cont
  | some allowed, name =>
    if name ∈ allowed then .cont else .blk

public theorem wl_undefined (name : Nat) :
    wlOutcome none name = .cont := by
  rfl

public theorem wl_member (allowed : List Nat) (name : Nat) :
    name ∈ allowed →
    wlOutcome (some allowed) name = .cont := by
  intro h
  simp [wlOutcome, h]

public theorem wl_nonmember (allowed : List Nat) (name : Nat) :
    name ∉ allowed →
    wlOutcome (some allowed) name = .blk := by
  intro h
  simp [wlOutcome, h]

public theorem wl_empty (name : Nat) :
    wlOutcome (some []) name = .blk := by
  simp [wlOutcome]

/-- Enforcement composes whitelist-first with permissions. -/
public def enforce
    (allowed : Option (List Nat)) (rules : List PRule)
    (name : Nat) (t a : List Char) : MOutcome :=
  match wlOutcome allowed name with
  | .blk => .blk
  | .cont => decideOutcome (matchPerm rules t a)

/-- A whitelist block never consults the rules. -/
public theorem enforce_wl_blocks
    (allowed : Option (List Nat)) (rules : List PRule)
    (name : Nat) (t a : List Char) :
    wlOutcome allowed name = .blk →
    enforce allowed rules name t a = .blk := by
  intro h
  simp [enforce, h]

/-- A whitelist pass defers to the permission verdict. -/
public theorem enforce_wl_passes
    (allowed : Option (List Nat)) (rules : List PRule)
    (name : Nat) (t a : List Char) :
    wlOutcome allowed name = .cont →
    enforce allowed rules name t a =
      decideOutcome (matchPerm rules t a) := by
  intro h
  simp [enforce, h]

/-- A deny blocks whatever the whitelist says. -/
public theorem enforce_deny
    (allowed : Option (List Nat)) (rules : List PRule)
    (name : Nat) (t a : List Char) :
    matchPerm rules t a = .deny →
    enforce allowed rules name t a = .blk := by
  intro h
  unfold enforce
  cases hwl : wlOutcome allowed name with
  | blk => rfl
  | cont => rw [h]; rfl

/-- A permission block means the verdict was not allow. -/
public theorem enforce_perm_part
    (allowed : Option (List Nat)) (rules : List PRule)
    (name : Nat) (t a : List Char) :
    wlOutcome allowed name = .cont →
    enforce allowed rules name t a = .blk →
    matchPerm rules t a ≠ .allow := by
  intro hwl h
  rw [enforce_wl_passes allowed rules name t a hwl] at h
  cases hm : matchPerm rules t a
  · simp [decideOutcome, hm] at h
  · decide
  · decide

/-- A deny traces to the rule that spoke, via the soundness law. -/
public theorem enforce_deny_traces
    (allowed : Option (List Nat)) (rules : List PRule)
    (name : Nat) (t a : List Char) :
    wlOutcome allowed name = .cont →
    enforce allowed rules name t a = .blk →
    matchPerm rules t a = .deny →
    ∃ r ∈ rules,
      r.decision = .deny ∧
        (globMatch r.tool t && globMatch r.action a) =
          true := by
  intro _ _ hden
  have h := matchPerm_sound rules t a .deny hden
  rcases h with hcontra | hex
  · simp at hcontra
  · exact hex

/-- Boolean rules for the bounded sweep. -/
public structure BRule where
  tb : Bool
  ab : Bool
  dec : Decision
deriving DecidableEq

public def bmatch : List BRule → Decision
  | [] => .ask
  | r :: rs => if r.tb && r.ab then r.dec else bmatch rs

public def bmatchNaive : List BRule → Decision
  | rules =>
    match rules.filter (fun r => r.tb && r.ab) with
    | [] => .ask
    | r :: _ => r.dec

/-- All twelve boolean rule shapes. -/
public def allShapes : List BRule :=
  [⟨true, true, .allow⟩, ⟨true, true, .deny⟩,
    ⟨true, true, .ask⟩, ⟨true, false, .allow⟩,
    ⟨true, false, .deny⟩, ⟨true, false, .ask⟩,
    ⟨false, true, .allow⟩, ⟨false, true, .deny⟩,
    ⟨false, true, .ask⟩, ⟨false, false, .allow⟩,
    ⟨false, false, .deny⟩, ⟨false, false, .ask⟩]

/-- Every rule-list of length at most two: 157 cases. -/
public def allLists : List (List BRule) :=
  [] ::
    (allShapes.map (· :: []) ++
      allShapes.flatMap fun r => allShapes.map fun s => [r, s])

/-- The sweep: loop equals naive on every short list. -/
public def sweepOk : Bool :=
  allLists.all fun rs => decide (bmatch rs = bmatchNaive rs)

#eval allLists.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

end CaliberEnforcement
