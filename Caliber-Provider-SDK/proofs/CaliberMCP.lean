module

namespace CaliberMCP

public def digitVal : Char → Option Nat
  | '0' => some 0
  | '1' => some 1
  | '2' => some 2
  | '3' => some 3
  | '4' => some 4
  | '5' => some 5
  | '6' => some 6
  | '7' => some 7
  | '8' => some 8
  | '9' => some 9
  | _ => none

public def parseNatAux : Nat → List Char → Option Nat
  | acc, [] => some acc
  | acc, c :: cs =>
    match digitVal c with
    | none => none
    | some d => parseNatAux (acc * 10 + d) cs

/-- Strict decimal id: digits only, at least one. -/
public def parseNat : List Char → Option Nat
  | [] => none
  | c :: cs => parseNatAux 0 (c :: cs)

public theorem parse_one : parseNat ['1'] = some 1 := by
  decide

public theorem parse_leading_zeros : parseNat ['0', '0', '2'] = some 2 := by
  decide

public theorem parse_garbage : parseNat ['a', 'b', 'c'] = none := by
  decide

public theorem parse_empty : parseNat [] = none := by
  rfl

public theorem parse_decimal : parseNat ['1', '.', '5'] = none := by
  decide

public theorem parse_big : parseNat ['1', '2', '3'] = some 123 := by
  decide

public def containsNat : List Nat → Nat → Bool
  | [], _ => false
  | x :: xs, n => (x == n) || containsNat xs n

public inductive MsgId where
  | noId
  | numId : Nat → MsgId
  | strId : List Char → MsgId
deriving DecidableEq

/-- The pending id a message settles, if any. -/
public def settlePending : List Nat → MsgId → Option Nat
  | _, .noId => none
  | pending, .numId n => if containsNat pending n then some n else none
  | pending, .strId s =>
    match parseNat s with
    | none => none
    | some n => if containsNat pending n then some n else none

public theorem settle_num_hit :
    settlePending [1, 2] (.numId 2) = some 2 := by
  decide

public theorem settle_num_miss :
    settlePending [1, 2] (.numId 9) = none := by
  decide

public theorem settle_str_hit :
    settlePending [1, 2] (.strId ['1']) = some 1 := by
  decide

public theorem settle_str_garbage :
    settlePending [1, 2] (.strId ['a', 'b', 'c']) = none := by
  decide

public theorem settle_no_id (pending : List Nat) :
    settlePending pending .noId = none := by
  rfl

/-- Request id sequence from a starting counter. -/
public def idsFrom : Nat → Nat → List Nat
  | _, 0 => []
  | start, count + 1 => start :: idsFrom (start + 1) count

public theorem ids_from_one : idsFrom 1 3 = [1, 2, 3] := by
  decide

public theorem ids_zero_count (start : Nat) : idsFrom start 0 = [] := by
  rfl

public inductive Outcome where
  | resolved
  | rejected : Int → Outcome
deriving DecidableEq

/-- Error presence wins over result. -/
public def outcome : Bool → Int → Outcome
  | true, code => .rejected code
  | false, _ => .resolved

public theorem err_wins : outcome true (-32600) = .rejected (-32600) := by
  rfl

public theorem ok_resolves : outcome false (-32600) = .resolved := by
  rfl

/-- Sweep: strict parsing over sampled strings. -/
public def sweepStrings : List (List Char) :=
  [['1'], ['0', '0', '2'], ['a'], ['1', '.', '5'], [], ['1', '2', '3']]

public def sweepExpected : List (Option Nat) :=
  [some 1, some 2, none, none, none, some 123]

#eval sweepStrings.length
#eval (sweepStrings.map parseNat) == sweepExpected

public theorem sweep_holds : (sweepStrings.map parseNat) == sweepExpected := by
  decide

/-- Session recovery: one reconnect, one replay, then stop. A 404 with a
    session id means the server forgot it; anything else is not recoverable
    (401 must never loop: bad credentials do not heal by retrying). -/
public inductive CallResult where
  | ok
  | gone
  | denied
deriving DecidableEq

public def classify (status : Nat) (hadSession : Bool) : CallResult :=
  if status == 200 then .ok
  else if status == 404 && hadSession then .gone
  else .denied

public theorem classify_ok : classify 200 true = .ok := by
  decide

public theorem classify_gone : classify 404 true = .gone := by
  decide

public theorem classify_no_session : classify 404 false = .denied := by
  decide

public theorem classify_auth : classify 401 true = .denied := by
  decide

public theorem classify_server : classify 500 true = .denied := by
  decide

/-- Attempts a call makes: the first try plus exactly one replay on expiry. -/
public def attempts (hadSession : Bool) (first : CallResult) : Nat :=
  match first with
  | .ok => 1
  | .denied => 1
  | .gone => if hadSession then 2 else 1

public theorem attempts_le_two (hadSession : Bool) (first : CallResult) :
    attempts hadSession first ≤ 2 := by
  cases first <;> cases hadSession <;> decide

public inductive Recovery where
  | recovered
  | failed
deriving DecidableEq

public def recover (hadSession : Bool) (first : CallResult) (replay : CallResult) : Recovery :=
  match first with
  | .ok => .recovered
  | .denied => .failed
  | .gone =>
    if hadSession then
      match replay with
      | .ok => .recovered
      | _ => .failed
    else .failed

public theorem recover_ok (replay : CallResult) : recover true .ok replay = .recovered := by
  rfl

public theorem recover_denied : recover true .denied .ok = .failed := by
  rfl

public theorem recover_gone_ok : recover true .gone .ok = .recovered := by
  rfl

public theorem recover_gone_denied : recover true .gone .denied = .failed := by
  rfl

public theorem recover_gone_nosession : recover false .gone .ok = .failed := by
  rfl

end CaliberMCP
