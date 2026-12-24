module

namespace CaliberSort

/-- Missing priorities default to 100. -/
public def prio : Option Nat → Nat
  | none => 100
  | some p => p

public theorem prio_none : prio none = 100 := by
  rfl

public theorem prio_some (p : Nat) : prio (some p) = p := by
  rfl

/-- Ascending insertion. -/
public def insertAsc (n : Nat) : List Nat → List Nat
  | [] => [n]
  | m :: rest => if n ≤ m then n :: m :: rest else m :: insertAsc n rest

public def sortAsc : List Nat → List Nat
  | [] => []
  | n :: rest => insertAsc n (sortAsc rest)

public def sortedAsc : List Nat → Bool
  | [] => true
  | [_] => true
  | a :: b :: rest => decide (a ≤ b) && sortedAsc (b :: rest)

public theorem asc_mem_insert (n x : Nat) (l : List Nat) :
    x ∈ insertAsc n l ↔ x = n ∨ x ∈ l := by
  induction l with
  | nil => simp [insertAsc]
  | cons m rest ih =>
    simp only [insertAsc]
    by_cases hle : n ≤ m
    · rw [if_pos hle]
      simp only [List.mem_cons]
    · have hle2 : ¬(n ≤ m) := by omega
      rw [if_neg hle2]
      simp only [List.mem_cons, ih]
      constructor
      · intro h
        rcases h with h | h | h
        · exact Or.inr (Or.inl h)
        · exact Or.inl h
        · exact Or.inr (Or.inr h)
      · intro h
        rcases h with h | h | h
        · exact Or.inr (Or.inl h)
        · exact Or.inl h
        · exact Or.inr (Or.inr h)

public theorem asc_head_le : ∀ (d : Nat) (ds : List Nat) (x : Nat),
    sortedAsc (d :: ds) = true → x ∈ d :: ds → d ≤ x := by
  intro d ds
  revert d
  induction ds with
  | nil =>
    intro d x h hm
    simp at hm
    omega
  | cons e es ih =>
    intro d x h hm
    simp only [sortedAsc] at h
    simp only [List.mem_cons] at hm
    rcases hm with rfl | hm2
    · omega
    · have hde : d ≤ e := by
        cases hc : decide (d ≤ e)
        · simp [hc] at h
        · exact of_decide_eq_true hc
      have hse : sortedAsc (e :: es) = true := by
        cases hx : sortedAsc (e :: es)
        · simp [hx] at h
        · rfl
      have hex : e ≤ x := ih e x hse (by simpa using hm2)
      omega

public theorem asc_sorted_insert (n : Nat) (l : List Nat) :
    sortedAsc l = true → sortedAsc (insertAsc n l) = true := by
  intro h
  induction l with
  | nil => simp [insertAsc, sortedAsc]
  | cons m rest ih =>
    by_cases hle : n ≤ m
    · simp [insertAsc, sortedAsc, hle, h]
    · cases rest with
      | nil =>
        have hmn : m ≤ n := by omega
        simp [insertAsc, sortedAsc, hle, hmn]
      | cons d ds =>
        by_cases hle2 : n ≤ d
        · have hmn : m ≤ n := by omega
          have hds : sortedAsc (d :: ds) = true := by
            cases hx : sortedAsc (d :: ds)
            · simp [sortedAsc, hx] at h
            · rfl
          simp [insertAsc, sortedAsc, hle, hle2, hmn, hds]
        · have hds : sortedAsc (d :: ds) = true := by
            cases hx : sortedAsc (d :: ds)
            · simp [sortedAsc, hx] at h
            · rfl
          have hihr := ih hds
          have hmd : m ≤ d := by
            cases hc : decide (m ≤ d)
            · simp [sortedAsc, hc] at h
            · exact of_decide_eq_true hc
          have hins : insertAsc n (d :: ds) = d :: insertAsc n ds := by
            simp [insertAsc, hle2]
          rw [hins] at hihr
          simp [insertAsc, sortedAsc, hle, hle2, hmd, hihr]

public theorem asc_sorted (l : List Nat) :
    sortedAsc (sortAsc l) = true := by
  induction l with
  | nil => simp [sortAsc, sortedAsc]
  | cons n rest ih =>
    simp only [sortAsc]
    exact asc_sorted_insert n (sortAsc rest) ih

public theorem asc_mem (x : Nat) (l : List Nat) :
    x ∈ sortAsc l ↔ x ∈ l := by
  induction l with
  | nil => simp [sortAsc]
  | cons n rest ih =>
    simp only [sortAsc, asc_mem_insert, ih, List.mem_cons]

public theorem asc_insert_length (n : Nat) (l : List Nat) :
    (insertAsc n l).length = l.length + 1 := by
  induction l with
  | nil => simp [insertAsc]
  | cons m rest ih =>
    simp only [insertAsc]
    by_cases hle : n ≤ m
    · rw [if_pos hle]
      simp only [List.length_cons]
    · have hle2 : ¬(n ≤ m) := by omega
      rw [if_neg hle2]
      simp only [List.length_cons, ih]

public theorem asc_length (l : List Nat) :
    (sortAsc l).length = l.length := by
  induction l with
  | nil => simp [sortAsc]
  | cons n rest ih =>
    simp only [sortAsc, asc_insert_length, ih, List.length_cons]

/-- Descending insertion (highest relevance first). -/
public def insertDesc (n : Nat) : List Nat → List Nat
  | [] => [n]
  | m :: rest => if m ≤ n then n :: m :: rest else m :: insertDesc n rest

public def sortDesc : List Nat → List Nat
  | [] => []
  | n :: rest => insertDesc n (sortDesc rest)

public def sortedDesc : List Nat → Bool
  | [] => true
  | [_] => true
  | a :: b :: rest => decide (b ≤ a) && sortedDesc (b :: rest)

public theorem desc_mem_insert (n x : Nat) (l : List Nat) :
    x ∈ insertDesc n l ↔ x = n ∨ x ∈ l := by
  induction l with
  | nil => simp [insertDesc]
  | cons m rest ih =>
    simp only [insertDesc]
    by_cases hle : m ≤ n
    · rw [if_pos hle]
      simp only [List.mem_cons]
    · have hle2 : ¬(m ≤ n) := by omega
      rw [if_neg hle2]
      simp only [List.mem_cons, ih]
      constructor
      · intro h
        rcases h with h | h | h
        · exact Or.inr (Or.inl h)
        · exact Or.inl h
        · exact Or.inr (Or.inr h)
      · intro h
        rcases h with h | h | h
        · exact Or.inr (Or.inl h)
        · exact Or.inl h
        · exact Or.inr (Or.inr h)

public theorem desc_head_le : ∀ (d : Nat) (ds : List Nat) (x : Nat),
    sortedDesc (d :: ds) = true → x ∈ d :: ds → x ≤ d := by
  intro d ds
  revert d
  induction ds with
  | nil =>
    intro d x h hm
    simp at hm
    omega
  | cons e es ih =>
    intro d x h hm
    simp only [sortedDesc] at h
    simp only [List.mem_cons] at hm
    rcases hm with rfl | hm2
    · omega
    · have hed : e ≤ d := by
        cases hc : decide (e ≤ d)
        · simp [hc] at h
        · exact of_decide_eq_true hc
      have hse : sortedDesc (e :: es) = true := by
        cases hx : sortedDesc (e :: es)
        · simp [hx] at h
        · rfl
      have hex : x ≤ e := ih e x hse (by simpa using hm2)
      omega

public theorem desc_sorted_insert (n : Nat) (l : List Nat) :
    sortedDesc l = true → sortedDesc (insertDesc n l) = true := by
  intro h
  induction l with
  | nil => simp [insertDesc, sortedDesc]
  | cons m rest ih =>
    by_cases hle : m ≤ n
    · simp [insertDesc, sortedDesc, hle, h]
    · cases rest with
      | nil =>
        have hnm : n ≤ m := by omega
        simp [insertDesc, sortedDesc, hle, hnm]
      | cons d ds =>
        by_cases hle2 : d ≤ n
        · have hnm : n ≤ m := by omega
          have hds : sortedDesc (d :: ds) = true := by
            cases hx : sortedDesc (d :: ds)
            · simp [sortedDesc, hx] at h
            · rfl
          simp [insertDesc, sortedDesc, hle, hle2, hnm, hds]
        · have hds : sortedDesc (d :: ds) = true := by
            cases hx : sortedDesc (d :: ds)
            · simp [sortedDesc, hx] at h
            · rfl
          have hihr := ih hds
          have hdm : d ≤ m := by
            cases hc : decide (d ≤ m)
            · simp [sortedDesc, hc] at h
            · exact of_decide_eq_true hc
          have hins : insertDesc n (d :: ds) = d :: insertDesc n ds := by
            simp [insertDesc, hle2]
          rw [hins] at hihr
          simp [insertDesc, sortedDesc, hle, hle2, hdm, hihr]

public theorem desc_sorted (l : List Nat) :
    sortedDesc (sortDesc l) = true := by
  induction l with
  | nil => simp [sortDesc, sortedDesc]
  | cons n rest ih =>
    simp only [sortDesc]
    exact desc_sorted_insert n (sortDesc rest) ih

public theorem desc_mem (x : Nat) (l : List Nat) :
    x ∈ sortDesc l ↔ x ∈ l := by
  induction l with
  | nil => simp [sortDesc]
  | cons n rest ih =>
    simp only [sortDesc, desc_mem_insert, ih, List.mem_cons]

public theorem desc_insert_length (n : Nat) (l : List Nat) :
    (insertDesc n l).length = l.length + 1 := by
  induction l with
  | nil => simp [insertDesc]
  | cons m rest ih =>
    simp only [insertDesc]
    by_cases hle : m ≤ n
    · rw [if_pos hle]
      simp only [List.length_cons]
    · have hle2 : ¬(m ≤ n) := by omega
      rw [if_neg hle2]
      simp only [List.length_cons, ih]

public theorem desc_length (l : List Nat) :
    (sortDesc l).length = l.length := by
  induction l with
  | nil => simp [sortDesc]
  | cons n rest ih =>
    simp only [sortDesc, desc_insert_length, ih, List.length_cons]

/-- Small values for the bounded sweep. -/
public def sweepVals : List Nat := [0, 1, 2]

/-- Every value list of length at most three: 40 cases. -/
public def sweepLists : List (List Nat) :=
  [[]] ++
    sweepVals.map (· :: []) ++
    (sweepVals.flatMap fun a => sweepVals.map fun b => [a, b]) ++
    sweepVals.flatMap fun a =>
      sweepVals.flatMap fun b => sweepVals.map fun c => [a, b, c]

/-- The sweep: both sorts check on every short list. -/
public def sweepOk : Bool :=
  sweepLists.all fun l =>
    sortedAsc (sortAsc l) &&
      decide ((sortAsc l).length = l.length) &&
      [0, 1, 2, 3].all fun x =>
        decide (x ∈ sortAsc l) == decide (x ∈ l) &&
      sortedDesc (sortDesc l) &&
      decide ((sortDesc l).length = l.length) &&
      [0, 1, 2, 3].all fun x =>
        decide (x ∈ sortDesc l) == decide (x ∈ l)

#eval sweepLists.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

end CaliberSort
