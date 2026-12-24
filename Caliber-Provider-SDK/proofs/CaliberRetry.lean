module

namespace CaliberRetry

/-- Digit values, explicit. -/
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

/-- Take leading digits, returning them in order plus the rest. -/
public def takeDigits : List Char → List Nat → List Nat × List Char
  | [], acc => (acc.reverse, [])
  | c :: rest, acc =>
    match digitVal c with
    | some d => takeDigits rest (d :: acc)
    | none => (acc.reverse, c :: rest)

/-- Fold in-order digits into a number. -/
public def foldDigitsAux : Nat → List Nat → Nat
  | acc, [] => acc
  | acc, d :: rest => foldDigitsAux (acc * 10 + d) rest

public def foldDigits (ds : List Nat) : Nat := foldDigitsAux 0 ds

/-- First parenthesized code wins. -/
public def extractCode : List Char → Option Nat
  | [] => none
  | '(' :: rest =>
    match takeDigits rest [] with
    | ([], _) => extractCode rest
    | (d :: ds, ')' :: _) => some (foldDigits (d :: ds))
    | (_ :: _, _ :: _) => extractCode rest
    | (_ :: _, []) => extractCode rest
  | _ :: rest => extractCode rest

public theorem extract_nil : extractCode [] = none := by
  rfl

public theorem extract_503 :
    extractCode ['(', '5', '0', '3', ')'] = some 503 := by
  decide

public theorem extract_plain :
    extractCode ['p', 'l', 'a', 'i', 'n'] = none := by
  decide

public theorem extract_nodigits :
    extractCode ['(', 'x', ')'] = none := by
  decide

public theorem extract_noclose :
    extractCode ['(', '1', '2'] = none := by
  decide

public theorem extract_first_wins :
    extractCode ['(', '4', '2', '9', ')', ' ', '(',
      '5', '0', '0', ')'] = some 429 := by
  decide

public theorem extract_empty_parens :
    extractCode ['(', ')'] = none := by
  decide

/-- Status membership, self-contained. -/
public def codeHit : Nat → List Nat → Bool
  | _, [] => false
  | c, h :: t => if c = h then true else codeHit c t

public theorem codeHit_nil (c : Nat) : codeHit c [] = false := by
  rfl

public theorem codeHit_head (c : Nat) (t : List Nat) :
    codeHit c (c :: t) = true := by
  simp [codeHit]

public theorem codeHit_tail (c h : Nat) (t : List Nat) (hne : c ≠ h) :
    codeHit c (h :: t) = codeHit c t := by
  simp [codeHit, hne]

/-- Retry choice: custom predicate wins, else code in list. -/
public def shouldRetry : Option Bool → Option Nat → List Nat → Bool
  | some custom, _, _ => custom
  | none, none, _ => false
  | none, some c, lst => codeHit c lst

public theorem shouldRetry_custom_true (code : Option Nat)
    (lst : List Nat) :
    shouldRetry (some true) code lst = true := by
  rfl

public theorem shouldRetry_custom_false (code : Option Nat)
    (lst : List Nat) :
    shouldRetry (some false) code lst = false := by
  rfl

public theorem shouldRetry_no_code (lst : List Nat) :
    shouldRetry none none lst = false := by
  rfl

/-- The default retryable statuses. -/
public def defaultStatuses : List Nat := [429, 500, 503]

public theorem default_has_429 : codeHit 429 defaultStatuses = true := by
  decide

public theorem default_has_500 : codeHit 500 defaultStatuses = true := by
  decide

public theorem default_has_503 : codeHit 503 defaultStatuses = true := by
  decide

public theorem default_misses_400 : codeHit 400 defaultStatuses = false := by
  decide

/-- Unjittered delay curve plus cap. -/
public def rawDelay (base : Nat) (attempt : Nat) : Nat :=
  base * 2 ^ attempt

public def capDelay (base attempt cap : Nat) : Nat :=
  Nat.min (rawDelay base attempt) cap

public theorem rawDelay_zero (base : Nat) : rawDelay base 0 = base := by
  simp [rawDelay]

public theorem rawDelay_step (base n : Nat) :
    rawDelay base (n + 1) = rawDelay base n * 2 := by
  rw [rawDelay, Nat.pow_succ]
  exact (Nat.mul_assoc _ _ _).symm

public theorem capDelay_bound (base attempt cap : Nat) :
    capDelay base attempt cap ≤ cap := by
  exact Nat.min_le_right _ _

/-- Effective delay with a Retry-After hint (RR-15): the hint is a
    floor, never a shortening. -/
public def effDelay (computed hint : Nat) : Nat :=
  Nat.max computed hint

/-- The effective delay is at least the calculated delay and at
    least the hint. -/
public theorem effDelay_floor (computed hint : Nat) :
    effDelay computed hint ≥ computed ∧ effDelay computed hint ≥ hint :=
  ⟨Nat.le_max_left _ _, Nat.le_max_right _ _⟩

/-- A larger hint raises the delay. -/
public theorem effDelay_raises : effDelay 850 5000 = 5000 := by
  decide

/-- A smaller hint leaves the calculated delay untouched. -/
public theorem effDelay_noop : effDelay 850 200 = 850 := by
  decide

/-- Delay-seconds parse to milliseconds. -/
public def secsToMs (n : Nat) : Nat := n * 1000

/-- Two seconds is two thousand milliseconds. -/
public theorem secsToMs_two : secsToMs 2 = 2000 := by
  decide

/-- Sweep corpus: message plus expected code. -/
public def sweepCorpus : List (List Char × Option Nat) :=
  [ ([], none)
  , (['p', 'l', 'a', 'i', 'n'], none)
  , (['(', '5', '0', '3', ')'], some 503)
  , (['(', '4', '2', '9', ')'], some 429)
  , (['(', '4', '0', '0', ')'], some 400)
  , (['(', 'x', ')'], none)
  , (['(', '1', '2'], none)
  , (['(', '4', '2', '9', ')', ' ', '(', '5', '0', '0', ')'],
      some 429)
  , (['n', 'o', ' ', '(', 'c', ')'], none)
  , (['(', '(', '5', '0', '3', ')', ')'], some 503)
  , (['e', ' ', '(', '5', '0', '0', ')'], some 500)
  , (['(', '0', '0', '7', ')'], some 7)
  ]

public def sweepOk : Bool :=
  sweepCorpus.all fun (msg, want) => extractCode msg == want

#eval sweepCorpus.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

end CaliberRetry
