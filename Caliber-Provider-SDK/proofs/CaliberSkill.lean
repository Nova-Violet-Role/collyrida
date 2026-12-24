module

namespace CaliberSkill

/-- A scored candidate: name plus confidence in thousandths,
    pre-computed by the matcher. The keyword/pattern matching
    itself (word boundaries, user regexes) stays suite-tested:
    `RegExp` is outside the kernel. -/
public structure Cand where
  name : List Char
  score : Nat
deriving DecidableEq

/-- Best candidate over a list, first wins ties: mirrors the loop,
    which keeps the incumbent unless the newcomer scores strictly
    higher. -/
public def bestFold : Option Cand → List Cand → Option Cand
  | best, [] => best
  | none, c :: cs => bestFold (some c) cs
  | some b, c :: cs =>
    if b.score < c.score then bestFold (some c) cs
    else bestFold (some b) cs

/-- Best candidate with a previous-skill tie-break: on a strict tie
    the previous skill displaces the incumbent, exactly the wired
    `DetectorContext` behavior. -/
public def bestPrev
    : Option Cand → List Cand → List Char → Option Cand
  | best, [], _ => best
  | none, c :: cs, prev => bestPrev (some c) cs prev
  | some b, c :: cs, prev =>
    if b.score < c.score then bestPrev (some c) cs prev
    else if c.score == b.score && c.name == prev then
      bestPrev (some c) cs prev
    else bestPrev (some b) cs prev

/-- Child boost in thousandths: `min(1000, s + c*w/1000)`. The
    division truncates sub-thousandths; both forms agree on every
    pinned fixture. -/
public def childBoost (s c w : Nat) : Nat :=
  Nat.min 1000 (s + c * w / 1000)

/-- Selecting from nothing finds nothing. -/
public theorem select_empty_none :
    bestFold none ([] : List Cand) = none := by
  decide

/-- A lone candidate wins. -/
public theorem select_single :
    bestFold none [⟨['a'], 800⟩] = some ⟨['a'], 800⟩ := by
  decide

/-- Selection picks the highest score. -/
public theorem select_picks_max :
    bestFold none [⟨['a'], 500⟩, ⟨['b'], 900⟩] =
      some ⟨['b'], 900⟩ := by
  decide

/-- Ties keep the first candidate. -/
public theorem select_first_wins_tie :
    bestFold none [⟨['a'], 800⟩, ⟨['b'], 800⟩] =
      some ⟨['a'], 800⟩ := by
  decide

/-- A tied previous skill displaces the incumbent. -/
public theorem select_prev_wins_tie :
    bestPrev none [⟨['a'], 800⟩, ⟨['b'], 800⟩] ['b'] =
      some ⟨['b'], 800⟩ := by
  decide

/-- An absent previous skill keeps first-wins. -/
public theorem select_prev_absent_first_wins :
    bestPrev none [⟨['a'], 800⟩, ⟨['b'], 800⟩] ['z'] =
      some ⟨['a'], 800⟩ := by
  decide

/-- A previous skill does not override a strict loss. -/
public theorem select_prev_needs_tie :
    bestPrev none [⟨['a'], 800⟩, ⟨['b'], 500⟩] ['b'] =
      some ⟨['a'], 800⟩ := by
  decide

/-- A large boost caps at one. -/
public theorem boost_caps :
    childBoost 900 900 500 = 1000 := by
  decide

/-- A small boost adds past the parent. -/
public theorem boost_adds :
    childBoost 500 500 500 = 750 := by
  decide

/-- Word characters for boundary checks: ASCII letters/digits/underscore
    plus Latin-1 letters. Core `Char.isAlpha` is ASCII-only (measured:
    é/É/ï/ß all false), so the model widens explicitly; the TS scan uses
    full Unicode `\p{L}\p{N}` — Greek/CJK neighbors are the named gap,
    outside every instance below. -/
public def isWordCharU (c : Char) : Bool :=
  c.isAlpha || c.isDigit || c == '_' ||
    ((0xC0 ≤ c.toNat && c.toNat ≤ 0xFF && c.toNat != 0xD7 && c.toNat != 0xF7) ||
      c.toNat == 0xB5 || c.toNat == 0xAA || c.toNat == 0xBA)

public def isPrefixOfChars : List Char → List Char → Bool
  | [], _ => true
  | _ :: _, [] => false
  | a :: as, b :: bs => (a == b) && isPrefixOfChars as bs

/-- An occurrence is exact when both neighbors are absent or non-word. -/
public def boundaryOk (before after : Option Char) : Bool :=
  (match before with
   | none => true
   | some c => !isWordCharU c) &&
  (match after with
   | none => true
   | some c => !isWordCharU c)

/-- Scan for an exact occurrence, tracking the previous character. -/
public def hasExactGo (needle : List Char) : List Char → Option Char → Bool
  | [], _ => false
  | h :: t, prev =>
    let after := ((h :: t).drop needle.length).head?
    (isPrefixOfChars needle (h :: t) && boundaryOk prev after) ||
      hasExactGo needle t (some h)

/-- Exact-occurrence test over lowercased text; the empty needle never
    occurs exactly (RR-06). -/
public def hasExactOccurrence (hay needle : List Char) : Bool :=
  if needle == [] then false else hasExactGo needle hay none

public theorem wordchar_accent : isWordCharU 'é' = true := by
  decide

public theorem exact_accented :
    hasExactOccurrence ['c', 'a', 'f', 'é', ' ', 'a', 'u'] ['c', 'a', 'f', 'é'] =
      true := by
  decide

public theorem exact_cpp_space :
    hasExactOccurrence ['c', '+', '+', ' ', 'p'] ['c', '+', '+'] = true := by
  decide

public theorem partial_cpp17 :
    hasExactOccurrence ['c', '+', '+', '1', '7'] ['c', '+', '+'] = false := by
  decide

public theorem exact_dotnet :
    hasExactOccurrence ['t', 'h', 'e', ' ', '.', 'n', 'e', 't', ' ']
      ['.', 'n', 'e', 't'] = true := by
  decide

public theorem partial_deployment :
    hasExactOccurrence ['d', 'e', 'p', 'l', 'o', 'y', 'm', 'e', 'n', 't']
      ['d', 'e', 'p', 'l', 'o', 'y'] = false := by
  decide

public theorem exact_read_hyphen :
    hasExactOccurrence ['r', 'e', 'a', 'd', '-', 'f'] ['r', 'e', 'a', 'd'] =
      true := by
  decide

public theorem partial_underscore :
    hasExactOccurrence ['r', 'e', 'a', 'd', '_', 'f', 'i', 'l', 'e']
      ['f', 'i', 'l', 'e'] = false := by
  decide

public theorem empty_needle_universal (hay : List Char) :
    hasExactOccurrence hay [] = false := by
  simp [hasExactOccurrence]

end CaliberSkill
