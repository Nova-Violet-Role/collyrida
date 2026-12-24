module

namespace CaliberHook

/-- Abstract hook outcomes. Payloads are opaque: only the action
    drives dispatch. -/
public inductive HAction where
  | cont
  | blk
  | mod
deriving DecidableEq

/-- Pure dispatch: first block wins, else last modify, else continue. -/
public def dispatchPure : List HAction → HAction
  | [] => .cont
  | .blk :: _ => .blk
  | .mod :: rest =>
    match dispatchPure rest with
    | .blk => .blk
    | _ => .mod
  | .cont :: rest => dispatchPure rest

public theorem dispatch_empty : dispatchPure [] = .cont := by
  rfl

public theorem dispatch_block_head (rest : List HAction) :
    dispatchPure (.blk :: rest) = .blk := by
  rfl

/-- Block fires exactly when a block is present. -/
public theorem dispatch_eq_block_iff (acts : List HAction) :
    dispatchPure acts = .blk ↔ .blk ∈ acts := by
  constructor
  · induction acts with
    | nil => intro h; simp [dispatchPure] at h
    | cons a rest ih =>
      intro h
      unfold dispatchPure at h
      cases a
      · simp only [List.mem_cons]
        apply Or.inr
        exact ih h
      · simp only [List.mem_cons]
        apply Or.inl
        trivial
      · cases hr : dispatchPure rest
        · simp [hr] at h
        · simp only [List.mem_cons]
          apply Or.inr
          exact ih hr
        · simp [hr] at h
  · induction acts with
    | nil => intro h; simp at h
    | cons a rest ih =>
      intro h
      unfold dispatchPure
      cases a
      · simp only [List.mem_cons] at h
        rcases h with hcon | hm
        · simp at hcon
        · exact ih hm
      · rfl
      · simp only [List.mem_cons] at h
        rcases h with hcon | hm
        · simp at hcon
        · have h2 := ih hm
          simp [h2]

/-- Modify fires exactly when no block is present but a modify is. -/
public theorem dispatch_eq_mod_iff (acts : List HAction) :
    dispatchPure acts = .mod ↔ .blk ∉ acts ∧ .mod ∈ acts := by
  constructor
  · induction acts with
    | nil => intro h; simp [dispatchPure] at h
    | cons a rest ih =>
      intro h
      unfold dispatchPure at h
      cases a
      · obtain ⟨hnb2, hm2⟩ := ih h
        constructor
        · simp only [List.mem_cons]
          intro hcon
          rcases hcon with h1 | h2
          · simp at h1
          · exact hnb2 h2
        · simp only [List.mem_cons]
          apply Or.inr
          exact hm2
      · simp at h
      · cases hr : dispatchPure rest
        · have hnb_rest : .blk ∉ rest := by
            intro hm2
            have hcon := Iff.mpr (dispatch_eq_block_iff rest) hm2
            simp [hr] at hcon
          constructor
          · simp only [List.mem_cons]
            intro hcon
            rcases hcon with h1 | h2
            · simp at h1
            · exact hnb_rest h2
          · simp only [List.mem_cons]
            apply Or.inl
            trivial
        · simp [hr] at h
        · obtain ⟨hnb2, hm2⟩ := ih hr
          constructor
          · simp only [List.mem_cons]
            intro hcon
            rcases hcon with h1 | h2
            · simp at h1
            · exact hnb2 h2
          · simp only [List.mem_cons]
            apply Or.inr
            exact hm2
  · induction acts with
    | nil => intro h; simp at h
    | cons a rest ih =>
      intro h
      obtain ⟨hnb, hm⟩ := h
      cases a
      · unfold dispatchPure
        apply ih
        constructor
        · simp only [List.mem_cons] at hnb ⊢
          intro hm2
          apply hnb
          exact Or.inr hm2
        · simp only [List.mem_cons] at hm ⊢
          rcases hm with hcon | hm2
          · simp at hcon
          · exact hm2
      · simp at hnb
      · unfold dispatchPure
        have hnb_rest : .blk ∉ rest := by
          simp only [List.mem_cons] at hnb ⊢
          intro hm2
          apply hnb
          exact Or.inr hm2
        have hnr : dispatchPure rest ≠ .blk := by
          intro hcon
          exact hnb_rest (Iff.mp (dispatch_eq_block_iff rest) hcon)
        cases hr : dispatchPure rest
        · rfl
        · exact (hnr hr).elim
        · rfl

/-- Dispatch always lands on one of the three outcomes. -/
public theorem dispatch_cases (acts : List HAction) :
    dispatchPure acts = .cont ∨
      dispatchPure acts = .blk ∨ dispatchPure acts = .mod := by
  cases hr : dispatchPure acts <;> simp

/-- Continue fires exactly when neither block nor modify is present. -/
public theorem dispatch_eq_cont_iff (acts : List HAction) :
    dispatchPure acts = .cont ↔ .blk ∉ acts ∧ .mod ∉ acts := by
  constructor
  · intro h
    have hnb : .blk ∉ acts := by
      intro hm2
      have hcon := Iff.mpr (dispatch_eq_block_iff acts) hm2
      simp [h] at hcon
    refine ⟨hnb, ?_⟩
    intro hm2
    have hcon := Iff.mpr (dispatch_eq_mod_iff acts) ⟨hnb, hm2⟩
    simp [h] at hcon
  · intro h
    obtain ⟨hnb, hnm⟩ := h
    rcases dispatch_cases acts with hcon | hcon | hcon
    · exact hcon
    · have hm2 := Iff.mp (dispatch_eq_block_iff acts) hcon
      exact absurd hm2 hnb
    · have hm2 := (Iff.mp (dispatch_eq_mod_iff acts) hcon).2
      exact absurd hm2 hnm

/-- The three outcomes for the bounded sweep. -/
public def sweepActs : List HAction := [.cont, .blk, .mod]

/-- Every action list of length at most three: 40 cases. -/
public def sweepLists : List (List HAction) :=
  [[]] ++
    sweepActs.map (· :: []) ++
    (sweepActs.flatMap fun a => sweepActs.map fun b => [a, b]) ++
    sweepActs.flatMap fun a =>
      sweepActs.flatMap fun b => sweepActs.map fun c => [a, b, c]

/-- The sweep: all three characterizations hold on every short list. -/
public def sweepOk : Bool :=
  sweepLists.all fun acts =>
    decide (dispatchPure acts = .blk) == decide (.blk ∈ acts) &&
      decide (dispatchPure acts = .mod) ==
        (decide (.blk ∉ acts) && decide (.mod ∈ acts)) &&
      decide (dispatchPure acts = .cont) ==
        (decide (.blk ∉ acts) && decide (.mod ∉ acts))

#eval sweepLists.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

end CaliberHook
