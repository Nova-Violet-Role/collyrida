module

namespace CaliberLoopState

/-- Loop phases. -/
public inductive Phase where
  | idle
  | gathering
  | planning
  | thinking
  | executing
  | verifying
  | done
  | err
deriving DecidableEq

/-- Token usage. -/
public structure Usage where
  input : Nat
  output : Nat

/-- Loop state. Counts are `Nat`: callers only ever add
    non-negative amounts (see L4D-17). -/
public structure LState where
  phase : Phase
  iter : Nat
  maxIter : Nat
  usage : Usage
  calls : Nat
  blocked : Bool
  error : Option Nat

/-- State actions. -/
public inductive Action where
  | nextPhase : Phase → Action
  | incr : Action
  | addToks : Nat → Nat → Action
  | addCalls : Nat → Action
  | setBlocked : Nat → Action
  | setError : Nat → Action
  | resetBlocked : Action

/-- Initial state. -/
public def initial (m : Nat) : LState :=
  ⟨.idle, 0, m, ⟨0, 0⟩, 0, false, none⟩

/-- One transition. -/
public def trans : LState → Action → LState
  | s, .nextPhase p => { s with phase := p }
  | s, .incr => { s with iter := s.iter + 1 }
  | s, .addToks i o =>
    { s with usage := ⟨s.usage.input + i, s.usage.output + o⟩ }
  | s, .addCalls n => { s with calls := s.calls + n }
  | s, .setBlocked r => { s with blocked := true, error := some r }
  | s, .setError e => { s with phase := .err, error := some e }
  | s, .resetBlocked => { s with blocked := false, error := none }

/-- Run a whole action list. -/
public def run (s : LState) (acts : List Action) : LState :=
  acts.foldl trans s

/-- Counters over action lists. -/
public def countIncr : List Action → Nat
  | [] => 0
  | .incr :: rest => 1 + countIncr rest
  | _ :: rest => countIncr rest

public def sumIn : List Action → Nat
  | [] => 0
  | .addToks i _ :: rest => i + sumIn rest
  | _ :: rest => sumIn rest

public def sumOut : List Action → Nat
  | [] => 0
  | .addToks _ o :: rest => o + sumOut rest
  | _ :: rest => sumOut rest

public def sumCalls : List Action → Nat
  | [] => 0
  | .addCalls n :: rest => n + sumCalls rest
  | _ :: rest => sumCalls rest

public theorem initial_shape (m : Nat) :
    (initial m).iter = 0 ∧
      (initial m).calls = 0 ∧
      (initial m).blocked = false ∧
      (initial m).maxIter = m ∧
      (initial m).phase = .idle := by
  refine ⟨?_, ?_, ?_, ?_, ?_⟩ <;> rfl

public theorem run_nil (s : LState) : run s [] = s := by
  rfl

public theorem run_cons (s : LState) (a : Action) (rest : List Action) :
    run s (a :: rest) = run (trans s a) rest := by
  simp [run, List.foldl_cons]

/-- Iterations count the increments, over any sequence. -/
public theorem iter_add (s : LState) :
    ∀ (acts : List Action),
    (run s acts).iter = s.iter + countIncr acts := by
  intro acts
  induction acts generalizing s with
  | nil => simp [run, countIncr]
  | cons a rest ih =>
    rw [run_cons]
    rw [ih]
    cases a <;> simp [trans, countIncr] <;> omega

/-- Input tokens add up, over any sequence. -/
public theorem tokens_in_add (s : LState) :
    ∀ (acts : List Action),
    (run s acts).usage.input = s.usage.input + sumIn acts := by
  intro acts
  induction acts generalizing s with
  | nil => simp [run, sumIn]
  | cons a rest ih =>
    rw [run_cons]
    rw [ih]
    cases a <;> simp [trans, sumIn] <;> omega

/-- Output tokens add up, over any sequence. -/
public theorem tokens_out_add (s : LState) :
    ∀ (acts : List Action),
    (run s acts).usage.output = s.usage.output + sumOut acts := by
  intro acts
  induction acts generalizing s with
  | nil => simp [run, sumOut]
  | cons a rest ih =>
    rw [run_cons]
    rw [ih]
    cases a <;> simp [trans, sumOut] <;> omega

/-- Tool calls add up, over any sequence. -/
public theorem calls_add (s : LState) :
    ∀ (acts : List Action),
    (run s acts).calls = s.calls + sumCalls acts := by
  intro acts
  induction acts generalizing s with
  | nil => simp [run, sumCalls]
  | cons a rest ih =>
    rw [run_cons]
    rw [ih]
    cases a <;> simp [trans, sumCalls] <;> omega

/-- The iteration cap never moves. -/
public theorem maxIter_unchanged (s : LState) :
    ∀ (acts : List Action), (run s acts).maxIter = s.maxIter := by
  intro acts
  induction acts generalizing s with
  | nil => simp [run]
  | cons a rest ih =>
    rw [run_cons]
    rw [ih]
    cases a <;> simp [trans]

/-- A trailing reset always unblocks. -/
public theorem blocked_after_reset (s : LState) (acts : List Action) :
    (run s (acts ++ [.resetBlocked])).blocked = false := by
  simp [run, List.foldl_append, trans]

public theorem set_blocked_blocks (s : LState) (r : Nat) :
    (trans s (.setBlocked r)).blocked = true := by
  rfl

public theorem error_forces_phase (s : LState) (e : Nat) :
    (trans s (.setError e)).phase = .err := by
  rfl

/-- Representative action alphabet for the bounded sweep. -/
public def sweepActs : List Action :=
  [.incr, .addToks 1 2, .addToks 0 0, .addCalls 3,
    .nextPhase .thinking, .nextPhase .done, .setBlocked 0,
    .setError 0, .resetBlocked]

/-- Every action list of length at most two: 91 cases. -/
public def sweepLists : List (List Action) :=
  [] ::
    (sweepActs.map (· :: []) ++
      sweepActs.flatMap fun a => sweepActs.map fun b => [a, b])

/-- The sweep: the four accumulation laws hold on every short list. -/
public def sweepOk : Bool :=
  sweepLists.all fun acts =>
    let e := run (initial 10) acts
    decide (e.iter = countIncr acts) &&
      decide (e.usage.input = sumIn acts) &&
      decide (e.usage.output = sumOut acts) &&
      decide (e.calls = sumCalls acts)

#eval sweepLists.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

end CaliberLoopState
