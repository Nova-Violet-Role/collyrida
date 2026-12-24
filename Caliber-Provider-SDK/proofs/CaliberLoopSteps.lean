module

public import CaliberHook

namespace CaliberLoopSteps

open CaliberHook

/-- Think tool gating: forced off, or on within the step cap. -/
public def toolsOn : Bool → Nat → Nat → Bool
  | forced, iter, max => !forced && decide (iter ≤ max)

public theorem gate_forced_off (i m : Nat) :
    toolsOn true i m = false := by
  rfl

public theorem gate_at_cap_on (i m : Nat) :
    i ≤ m → toolsOn false i m = true := by
  intro h
  simp [toolsOn, h]

public theorem gate_over_cap_off (i m : Nat) :
    m < i → toolsOn false i m = false := by
  intro h
  have hle : ¬(i ≤ m) := by omega
  simp [toolsOn, hle]

/-- Message parts: text carries characters, anything else is skipped. -/
public inductive Part where
  | txt : List Char → Part
  | other : Part

public def extract : List Part → List Char
  | [] => []
  | .txt s :: rest => s ++ extract rest
  | .other :: rest => extract rest

public theorem extract_nil : extract [] = [] := by
  rfl

public theorem extract_text (s : List Char) (rest : List Part) :
    extract (.txt s :: rest) = s ++ extract rest := by
  rfl

public theorem extract_other (rest : List Part) :
    extract (.other :: rest) = extract rest := by
  rfl

public theorem extract_append (a b : List Part) :
    extract (a ++ b) = extract a ++ extract b := by
  induction a with
  | nil => simp [extract]
  | cons p rest ih =>
    cases p <;> simp [extract, ih, List.append_assoc]

/-- Assistant message parts: one text part exactly when non-empty. -/
public def partCount : Bool → Nat → Nat
  | hasText, nCalls => (if hasText then 1 else 0) + nCalls

public theorem parts_empty (n : Nat) : partCount false n = n := by
  simp [partCount]

public theorem parts_text (n : Nat) : partCount true n = n + 1 := by
  simp [partCount]
  omega

/-- Execute stops at the first block. -/
public def execBlocked : List HAction → Bool
  | [] => false
  | .blk :: _ => true
  | _ :: rest => execBlocked rest

public theorem exec_blocked_iff (acts : List HAction) :
    execBlocked acts = true ↔ .blk ∈ acts := by
  constructor
  · induction acts with
    | nil => intro h; simp [execBlocked] at h
    | cons a rest ih =>
      intro h
      cases a
      · simp [execBlocked] at h
        simp only [List.mem_cons]
        apply Or.inr
        exact ih h
      · simp only [List.mem_cons]
        apply Or.inl
        trivial
      · simp [execBlocked] at h
        simp only [List.mem_cons]
        apply Or.inr
        exact ih h
  · induction acts with
    | nil => intro h; simp at h
    | cons a rest ih =>
      intro h
      cases a
      · simp [execBlocked]
        simp only [List.mem_cons] at h
        rcases h with hcon | hm
        · simp at hcon
        · exact ih hm
      · simp [execBlocked]
      · simp [execBlocked]
        simp only [List.mem_cons] at h
        rcases h with hcon | hm
        · simp at hcon
        · exact ih hm

/-- Verify inverts: block means keep looping. -/
public def shouldCont : HAction → Bool
  | .blk => false
  | _ => true

public theorem shouldCont_blk : shouldCont .blk = false := by
  rfl

public theorem shouldCont_cont : shouldCont .cont = true := by
  rfl

public theorem shouldCont_mod : shouldCont .mod = true := by
  rfl

/-- Batch slots after hook resolution (RR-13): once a block lands,
    that call and every later call carry a blocked slot, so the
    batch always yields one result per call. -/
public inductive Slot where
  | ran
  | blkSlot
deriving DecidableEq

/-- Fill slots with a blocked latch: ran until the first block,
    blocked from there on. -/
public def fillGo : Bool → List HAction → List Slot
  | _, [] => []
  | true, _ :: rest => .blkSlot :: fillGo true rest
  | false, .blk :: rest => .blkSlot :: fillGo true rest
  | false, _ :: rest => .ran :: fillGo false rest

/-- Batch slots for one execute pass. -/
public def fillAfterBlock : List HAction → List Slot :=
  fillGo false

/-- Every call gets exactly one slot. -/
public theorem fill_length (acts : List HAction) :
    (fillAfterBlock acts).length = acts.length := by
  have h : ∀ (b : Bool) (xs : List HAction),
      (fillGo b xs).length = xs.length := by
    intro b xs
    induction xs generalizing b with
    | nil => rfl
    | cons a as ih =>
      cases b <;> cases a <;> simp [fillGo, ih]
  exact h false acts

/-- A mid-batch block blocks the suffix, preserving earlier runs. -/
public theorem fill_block_suffix :
    fillAfterBlock [.cont, .blk, .cont] =
      [.ran, .blkSlot, .blkSlot] := by
  decide

/-- Part kinds on the assistant-message wire (RR-19). -/
public inductive PTag where
  | pText
  | pTool
  | pReason
deriving DecidableEq

/-- The wire keeps text and tool parts; reasoning never persists. -/
public def wireTags : List PTag → List PTag
  | [] => []
  | .pReason :: rest => wireTags rest
  | t :: rest => t :: wireTags rest

/-- A mixed part list wires to its non-reasoning parts. -/
public theorem wire_drops_reasoning :
    wireTags [.pText, .pReason, .pTool] = [.pText, .pTool] := by
  decide

/-- No reasoning tag survives the wire filter, universally. -/
public theorem wireTags_ne_reason : ∀ (ts : List PTag) (t : PTag),
    t ∈ wireTags ts → t ≠ .pReason := by
  intro ts
  induction ts with
  | nil => intro t h; simp [wireTags] at h
  | cons x xs ih =>
    intro t h
    cases x with
    | pReason =>
      have h' : t ∈ wireTags xs := by simpa [wireTags] using h
      exact ih t h'
    | pText =>
      have h' : t ∈ PTag.pText :: wireTags xs := by simpa [wireTags] using h
      rcases List.mem_cons.mp h' with rfl | h''
      · simp
      · exact ih t h''
    | pTool =>
      have h' : t ∈ PTag.pTool :: wireTags xs := by simpa [wireTags] using h
      rcases List.mem_cons.mp h' with rfl | h''
      · simp
      · exact ih t h''

end CaliberLoopSteps
