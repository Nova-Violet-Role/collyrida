module

namespace CaliberPgStore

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

public def parseNat : List Char → Option Nat
  | [] => none
  | c :: cs => parseNatAux 0 (c :: cs)

/-- A timestamp as it can arrive from the wire: number or digit string. -/
public inductive TsVal where
  | numVal : Nat → TsVal
  | strVal : List Char → TsVal
deriving DecidableEq

/-- Coercion to a numeric timestamp. -/
public def coerceTs : TsVal → Nat
  | .numVal n => n
  | .strVal s => (parseNat s).getD 0

public theorem coerce_number : coerceTs (.numVal 42) = 42 := by
  rfl

public theorem coerce_string :
    coerceTs (.strVal ['1', '7', '0', '0']) = 1700 := by
  decide

public theorem coerce_zero_string :
    coerceTs (.strVal ['0']) = 0 := by
  decide

public theorem coerce_garbage_zero :
    coerceTs (.strVal ['a']) = 0 := by
  decide

/-- Quoted schema-qualified table name. -/
public def quoteIdent (schema table : List Char) : List Char :=
  ['"'] ++ schema ++ ['"', '.', '"'] ++ table ++ ['"']

public theorem quote_default :
    quoteIdent ['p', 'u', 'b', 'l', 'i', 'c'] ['m', 'e', 'm', 'o', 'r', 'i', 'e', 's'] =
      ['"', 'p', 'u', 'b', 'l', 'i', 'c', '"', '.', '"', 'm', 'e', 'm', 'o',
        'r', 'i', 'e', 's', '"'] := by
  decide

public theorem quote_custom :
    quoteIdent ['a', 'p', 'p'] ['t', '1'] =
      ['"', 'a', 'p', 'p', '"', '.', '"', 't', '1', '"'] := by
  decide

/-- Sweep: coercion over sampled wire values. -/
public def sweepVals : List TsVal :=
  [.numVal 5, .strVal ['1', '7', '0', '0'], .strVal ['0'], .strVal ['x']]

#eval sweepVals.map coerceTs

public theorem sweep_holds : sweepVals.map coerceTs = [5, 1700, 0, 0] := by
  decide

end CaliberPgStore
