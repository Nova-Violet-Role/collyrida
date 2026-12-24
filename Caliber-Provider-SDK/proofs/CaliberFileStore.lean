module

namespace CaliberFileStore

public inductive FType where
  | tUser
  | tFeedback
  | tProject
  | tReference
deriving DecidableEq

public structure FEnt where
  t : FType
  id : Nat
deriving DecidableEq

public def containsType : List FType → FType → Bool
  | [], _ => false
  | x :: xs, t => (x == t) || containsType xs t

public def filterEnts : List FType → List FEnt → List FEnt
  | _, [] => []
  | ts, e :: rest =>
    if containsType ts e.t then e :: filterEnts ts rest
    else filterEnts ts rest

/-- Type filter as the store applies it: no filter keeps everything. -/
public def filterByTypes : Option (List FType) → List FEnt → List FEnt
  | none, entries => entries
  | some ts, entries => filterEnts ts entries

public def userEnt : FEnt := { t := .tUser, id := 1 }
public def feedbackEnt : FEnt := { t := .tFeedback, id := 2 }
public def projectEnt : FEnt := { t := .tProject, id := 3 }

public theorem filter_none (entries : List FEnt) :
    filterByTypes none entries = entries := by
  rfl

public theorem filter_single :
    filterByTypes (some [.tFeedback]) [userEnt, feedbackEnt, projectEnt] =
      [feedbackEnt] := by
  decide

public theorem filter_multi :
    filterByTypes (some [.tUser, .tProject])
        [userEnt, feedbackEnt, projectEnt] =
      [userEnt, projectEnt] := by
  decide

public theorem filter_empty_list :
    filterByTypes (some []) [userEnt, feedbackEnt] = [] := by
  decide

public theorem filter_keeps_order :
    filterByTypes (some [.tProject, .tUser])
        [userEnt, feedbackEnt, projectEnt] =
      [userEnt, projectEnt] := by
  decide

public theorem filter_length_le (ts : List FType) (entries : List FEnt) :
    (filterByTypes (some ts) entries).length ≤ entries.length := by
  induction entries with
  | nil => simp [filterByTypes, filterEnts]
  | cons e rest ih =>
    have ih' : (filterEnts ts rest).length ≤ rest.length := ih
    simp only [filterByTypes, filterEnts]
    split
    · simp
      omega
    · simp
      omega

public theorem filter_empty_types (entries : List FEnt) :
    filterByTypes (some []) entries = [] := by
  induction entries with
  | nil => rfl
  | cons e rest ih =>
    have ih' : filterEnts [] rest = [] := ih
    simp [filterByTypes, filterEnts, containsType, ih']

/-- Store file name: id plus extension. -/
public def fileName (id ext : List Char) : List Char := id ++ ext

public theorem name_json :
    fileName ['m', '1'] ['.', 'j', 's', 'o', 'n'] =
      ['m', '1', '.', 'j', 's', 'o', 'n'] := by
  decide

public theorem name_custom :
    fileName ['m', '1'] ['.', 'm', 'e', 'm'] =
      ['m', '1', '.', 'm', 'e', 'm'] := by
  decide

public theorem name_empty_id (ext : List Char) :
    fileName [] ext = ext := by
  rfl

/-- Record file name length is id plus extension, nothing hidden. -/
public theorem fileName_length (id ext : List Char) :
    (fileName id ext).length = id.length + ext.length := by
  simp [fileName]

/-- A record file name ends with the extension it was built from. -/
public theorem fileName_ends_ext (id ext : List Char) :
    fileName id ext = id ++ ext := by
  rfl

/-- Strip path separators from a caller-supplied id (RR-33). -/
public def safeId : List Char → List Char
  | [] => []
  | c :: rest =>
    if c = '/' ∨ c = '\\' then safeId rest else c :: safeId rest

public theorem safeId_no_sep (cs : List Char) :
    ∀ c ∈ safeId cs, c ≠ '/' ∧ c ≠ '\\' := by
  induction cs with
  | nil =>
    intro c hc
    simp [safeId] at hc
  | cons x xs ih =>
    by_cases h : x = '/' ∨ x = '\\'
    · simp only [safeId, h, if_true]
      exact ih
    · have hx1 : x ≠ '/' := fun e => h (Or.inl e)
      have hx2 : x ≠ '\\' := fun e => h (Or.inr e)
      simp only [safeId, h, if_false]
      intro c hc
      simp at hc
      rcases hc with rfl | hc
      · exact ⟨hx1, hx2⟩
      · exact ih c hc


/-- Sweep: filter lengths over sampled type lists. -/
public def sweepTypeLists : List (List FType) :=
  [[], [.tUser], [.tFeedback], [.tUser, .tProject],
    [.tUser, .tFeedback, .tProject, .tReference]]

public def sweepLengths : List Nat :=
  (sweepTypeLists.map fun ts =>
    (filterByTypes (some ts) [userEnt, feedbackEnt, projectEnt]).length)

#eval sweepLengths

public theorem sweep_holds : sweepLengths = [0, 1, 1, 2, 3] := by
  decide

end CaliberFileStore
