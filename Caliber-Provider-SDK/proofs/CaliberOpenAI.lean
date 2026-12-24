module

namespace CaliberOpenAI

/-- Wire finish reasons as they arrive. -/
public inductive WireReason where
  | wStop
  | wTool
  | wLength
  | wOther
deriving DecidableEq

/-- Mapped finish reasons. -/
public inductive Finish where
  | fStop
  | fTool
  | fLength
  | fError
deriving DecidableEq

public def mapFinish : WireReason → Finish
  | .wStop => .fStop
  | .wTool => .fTool
  | .wLength => .fLength
  | .wOther => .fError

public theorem map_stop : mapFinish .wStop = .fStop := by
  rfl

public theorem map_tool : mapFinish .wTool = .fTool := by
  rfl

public theorem map_length : mapFinish .wLength = .fLength := by
  rfl

public theorem map_other : mapFinish .wOther = .fError := by
  rfl

/-- Finish latch: no wire reason yet keeps the initial stop. -/
public def finishReasonOf : Option WireReason → Finish
  | none => .fStop
  | some w => mapFinish w

public theorem fr_none : finishReasonOf none = .fStop := by
  rfl

public theorem fr_other : finishReasonOf (some .wOther) = .fError := by
  rfl

/-- Pending tool call state keyed by stream index. -/
public structure Pend where
  idx : Nat
  id : List Char
  name : List Char
  args : List Char
deriving DecidableEq

public def setAt : List Pend → Pend → List Pend
  | [], p => [p]
  | x :: xs, p => if x.idx == p.idx then p :: xs else x :: setAt xs p

public def appendAt : List Pend → Nat → List Char → List Pend
  | [], _, _ => []
  | x :: xs, i, d =>
    if x.idx == i then { x with args := x.args ++ d } :: xs
    else x :: appendAt xs i d

public def argsOf : List Pend → Nat → Option (List Char)
  | [], _ => none
  | x :: xs, i => if x.idx == i then some x.args else argsOf xs i

public def startPend : Pend :=
  { idx := 0, id := ['t', 'c', '1'], name := ['r', 'e', 'a', 'd'],
    args := ['{', '"', 'p', 'a'] }

public def tailDelta : List Char := ['t', 'h', '"', ':', '"', '/', 'a', '"', '}']

public theorem set_fresh :
    argsOf (setAt [] startPend) 0 = some startPend.args := by
  decide

public theorem append_accumulates :
    argsOf (appendAt (setAt [] startPend) 0 tailDelta) 0 =
      some (startPend.args ++ tailDelta) := by
  decide

public theorem append_missing_empty :
    appendAt [] 0 tailDelta = [] := by
  rfl

public theorem append_missing_other :
    appendAt [startPend] 9 tailDelta = [startPend] := by
  decide

public theorem set_replaces :
    argsOf (setAt [startPend] { startPend with args := ['x'] }) 0 =
      some ['x'] := by
  decide

public theorem append_keeps_identity :
    appendAt [startPend] 0 tailDelta =
      [{ startPend with args := startPend.args ++ tailDelta }] := by
  decide

public def secondPend : Pend :=
  { idx := 1, id := ['t', 'c', '2'], name := ['w', 'r', 'i', 't', 'e'],
    args := ['{', '"', 'p', '"', ':', '2', '}'] }

public theorem completed_two_order :
    setAt (setAt [] startPend) secondPend =
      [startPend, secondPend] := by
  decide

/-- Reasoning accumulation and completion. -/
public def accReason (acc delta : List Char) : List Char := acc ++ delta

public def completeReason : List Char → Option (List Char)
  | [] => none
  | s => some s

public theorem reason_complete_empty : completeReason [] = none := by
  rfl

public theorem reason_complete_nonempty (s : List Char) (hs : s ≠ []) :
    completeReason s = some s := by
  cases s with
  | nil => exact absurd rfl hs
  | cons x xs => rfl

public theorem reason_two_deltas :
    completeReason (accReason (accReason [] ['A', 'B']) ['C', 'D']) =
      some ['A', 'B', 'C', 'D'] := by
  decide

/-- Both reasoning wire fields concatenate content-first. -/
public def deltaReason (rc r : Option (List Char)) : List Char :=
  rc.getD [] ++ r.getD []

public theorem reason_both_fields :
    deltaReason (some ['A', 'B']) (some ['X', 'Y']) = ['A', 'B', 'X', 'Y'] := by
  decide

/-- Sweep: every wire reason maps as the table says. -/
public def sweepWires : List WireReason :=
  [.wStop, .wTool, .wLength, .wOther, .wOther]

public def sweepExpected : List Finish :=
  [.fStop, .fTool, .fLength, .fError, .fError]

#eval sweepWires.length
#eval (sweepWires.map mapFinish) == sweepExpected

public theorem sweep_holds : (sweepWires.map mapFinish) == sweepExpected := by
  decide

/-- JSON value shapes for tool-argument validity (RR-18). -/
public inductive JVal where
  | jNull
  | jNum
  | jStr
  | jArr
  | jObj
deriving DecidableEq

/-- Parsed arguments are kept only when the value is an object. -/
public def argsOk : JVal → Bool
  | .jObj => true
  | _ => false

/-- Object arguments pass; every other shape falls back to empty. -/
public theorem argsOk_table :
    argsOk .jObj = true ∧ argsOk .jArr = false ∧
    argsOk .jNum = false ∧ argsOk .jStr = false ∧
    argsOk .jNull = false := by
  decide

/-- Array content joins only the text parts, skipping the rest. -/
public def joinTexts : List (Option (List Char)) → List Char
  | [] => []
  | some s :: rest => s ++ joinTexts rest
  | none :: rest => joinTexts rest

/-- Mixed parts join to their text concatenation. -/
public theorem joinTexts_mixed :
    joinTexts [some ['A'], none, some ['B']] = ['A', 'B'] := by
  decide

end CaliberOpenAI
