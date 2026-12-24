module

namespace CaliberErrors

/-- Character-level prefix test, structural and kernel-computable. -/
public def isPrefixOfChars : List Char → List Char → Bool
  | [], _ => true
  | _ :: _, [] => false
  | n :: ns, h :: hs => (n == h) && isPrefixOfChars ns hs

/-- Character-level substring test: `isInfixOfChars needle hay`.
    Empty needle matches, like `String.includes("")`. -/
public def isInfixOfChars (needle : List Char) : List Char → Bool
  | [] => needle == []
  | h :: hs => isPrefixOfChars needle (h :: hs) || isInfixOfChars needle hs

/-- The default retry matcher over character sequences: fires iff a listed
    status appears in parens. Statuses arrive pre-rendered as digit lists
    because `Int.toString` does not reduce in the kernel here; the digit
    lists below are transcribed from the `errors.ts` message formats, and
    the `caliber-errors` suite pins the actual strings. -/
public def parenMatcherChars (statuses : List (List Char)) (message : List Char) : Bool :=
  statuses.any (fun digits => isInfixOfChars (['('] ++ digits ++ [')']) message)

public theorem fires_503 :
    parenMatcherChars [['4', '2', '9'], ['5', '0', '0'], ['5', '0', '3']]
      ['L', 'L', 'M', ' ', 'r', 'e', 'q', 'u', 'e', 's', 't', ' ', 'f', 'a', 'i', 'l', 'e', 'd', ' ',
        '(', '5', '0', '3', ')', ':', ' ', 'b', 'u', 's', 'y'] = true := by
  decide

public theorem misses_400 :
    parenMatcherChars [['4', '2', '9'], ['5', '0', '0'], ['5', '0', '3']]
      ['L', 'L', 'M', ' ', 'r', 'e', 'q', 'u', 'e', 's', 't', ' ', 'f', 'a', 'i', 'l', 'e', 'd', ' ',
        '(', '4', '0', '0', ')', ':', ' ', 'b', 'a', 'd'] = false := by
  decide

public theorem fires_529_multi :
    parenMatcherChars [['4', '2', '9'], ['5', '0', '0'], ['5', '0', '3'], ['5', '0', '4'], ['5', '2', '9']]
      ['L', 'L', 'M', ' ', 'r', 'e', 'q', 'u', 'e', 's', 't', ' ', 'f', 'a', 'i', 'l', 'e', 'd', ' ',
        '(', '5', '2', '9', ')', ':', ' ', 'c', 'u', 't'] = true := by
  decide

public theorem misses_plain :
    parenMatcherChars [['4', '2', '9'], ['5', '0', '0'], ['5', '0', '3']]
      ['S', 'e', 'r', 'v', 'i', 'c', 'e', ' ', 'U', 'n', 'a', 'v', 'a', 'i', 'l', 'a', 'b', 'l', 'e'] = false := by
  decide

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

/-- Reads a digit run; stops at the first non-digit once started. -/
public def readDigitsGo : Nat → Bool → List Char → Option (Nat × List Char)
  | acc, started, [] => if started then some (acc, []) else none
  | acc, started, c :: cs =>
    match digitVal c with
    | some d => readDigitsGo (acc * 10 + d) true cs
    | none => if started then some (acc, c :: cs) else none

/-- First-match extraction, mirroring `/\((\d+)\)/`: the first paren group
    holding digits only, scanning past paren groups that do not. -/
public def findStatus : List Char → Option Nat
  | [] => none
  | '(' :: rest =>
    match readDigitsGo 0 false rest with
    | some (n, ')' :: _) => some n
    | _ => findStatus rest
  | _ :: rest => findStatus rest

public def containsNat : List Nat → Nat → Bool
  | [], _ => false
  | x :: xs, n => (x == n) || containsNat xs n

/-- The faithful retry predicate: first extracted status, then membership. -/
public def firstMatcher (statuses : List Nat) (message : List Char) : Bool :=
  match findStatus message with
  | some n => containsNat statuses n
  | none => false

public theorem first_503 :
    firstMatcher [429, 500, 503] ['(', '5', '0', '3', ')'] = true := by
  decide

public theorem first_blocks_later :
    firstMatcher [429, 500, 503]
      ['(', '4', '0', '0', ')', ' ', '(', '5', '0', '3', ')'] = false := by
  decide

/-- The older any-infix model disagrees on the same message. -/
public theorem any_infix_diverges :
    parenMatcherChars [['5', '0', '3']]
      ['(', '4', '0', '0', ')', ' ', '(', '5', '0', '3', ')'] = true := by
  decide

public theorem json_body_503 :
    firstMatcher [429, 500, 503]
      ['{', '"', '(', '5', '0', '3', ')', '"', '}'] = true := by
  decide

public theorem skip_nondigit :
    firstMatcher [429, 500, 503]
      ['(', 'a', 'b', 'c', ')', ' ', '(', '4', '2', '9', ')'] = true := by
  decide

public theorem unterminated_misses :
    firstMatcher [429, 500, 503] ['(', '5', '0', '3'] = false := by
  decide

public theorem empty_parens_then_500 :
    firstMatcher [429, 500, 503]
      ['(', ')', ' ', '(', '5', '0', '0', ')'] = true := by
  decide

public theorem nested_inner :
    firstMatcher [429, 500, 503] ['(', '(', '5', '0', '3', ')', ')'] = true := by
  decide

public theorem zero_status :
    firstMatcher [429, 500, 503] ['(', '0', ')'] = false := by
  decide

public theorem big_unlisted :
    firstMatcher [429, 500, 503]
      ['(', '1', '2', '3', '4', '5', '6', ')'] = false := by
  decide

public theorem findStatus_none_of_no_paren (s : List Char)
    (h : ∀ c ∈ s, c ≠ '(') : findStatus s = none := by
  induction s with
  | nil => rfl
  | cons c cs ih =>
    have hc : c ≠ '(' := h c (by simp)
    have ih' := ih (fun x hx => h x (List.mem_cons_of_mem c hx))
    simp [findStatus, hc, ih']

/-- Sweep: first-match verdicts over the corpus shapes. -/
public def sweepMessages : List (List Char) :=
  [ ['(', '5', '0', '3', ')'],
    ['(', '4', '0', '0', ')', ' ', '(', '5', '0', '3', ')'],
    ['(', 'a', 'b', 'c', ')', ' ', '(', '4', '2', '9', ')'],
    ['(', '5', '0', '3'],
    ['(', ')', ' ', '(', '5', '0', '0', ')'],
    ['(', '(', '5', '0', '3', ')', ')'],
    ['(', '0', ')'],
    ['S', 'e', 'r', 'v', 'i', 'c', 'e'] ]

#eval sweepMessages.map (firstMatcher [429, 500, 503])

public theorem sweep_holds :
    sweepMessages.map (firstMatcher [429, 500, 503]) =
      [true, false, true, false, true, true, false, false] := by
  decide

end CaliberErrors
