module

namespace CaliberMemory

/-- ASCII lowercase over one character, by explicit table: the
    kernel-computable form of the lowering `scoreRelevance` applies to
    entry fields. `Char.toNat`/`ofNat` reduction is not relied on. -/
public def toLowerChar : Char → Char
  | 'A' => 'a' | 'B' => 'b' | 'C' => 'c' | 'D' => 'd' | 'E' => 'e'
  | 'F' => 'f' | 'G' => 'g' | 'H' => 'h' | 'I' => 'i' | 'J' => 'j'
  | 'K' => 'k' | 'L' => 'l' | 'M' => 'm' | 'N' => 'n' | 'O' => 'o'
  | 'P' => 'p' | 'Q' => 'q' | 'R' => 'r' | 'S' => 's' | 'T' => 't'
  | 'U' => 'u' | 'V' => 'v' | 'W' => 'w' | 'X' => 'x' | 'Y' => 'y'
  | 'Z' => 'z'
  | c => c

/-- Lower a character sequence. -/
public def lowerChars : List Char → List Char
  | [] => []
  | c :: cs => toLowerChar c :: lowerChars cs

/-- Character-sequence prefix test. -/
public def isPrefixOfChars : List Char → List Char → Bool
  | [], _ => true
  | _ :: _, [] => false
  | x :: xs, y :: ys => (x == y) && isPrefixOfChars xs ys

/-- Character-sequence infix test. Empty matches, like `String.includes("")`. -/
public def isInfixOfChars : List Char → List Char → Bool
  | [], _ => true
  | _ :: _, [] => false
  | q@(_ :: _), h :: ys =>
    isPrefixOfChars q (h :: ys) || isInfixOfChars q ys

/-- The whitespace the word split breaks on: space, tab, newline,
    carriage return. The original splits on `/\s+/`, which also covers
    form feed, vertical tab, and unicode spaces; those are outside
    this model. -/
public def isSpaceChar : Char → Bool
  | ' ' => true | '\t' => true | '\n' => true | '\r' => true
  | _ => false

/-- Drop leading whitespace. -/
public def dropSpaces : List Char → List Char
  | [] => []
  | c :: cs => if isSpaceChar c then dropSpaces cs else c :: cs

/-- Take one whitespace-delimited word. -/
public def takeWord : List Char → List Char
  | [] => []
  | c :: cs => if isSpaceChar c then [] else c :: takeWord cs

/-- Drop one whitespace-delimited word, leaving the rest. -/
public def dropWord : List Char → List Char
  | [] => []
  | c :: cs => if isSpaceChar c then c :: cs else dropWord cs

/-- Split into words, fuelled by the input length plus one: each step
    consumes at least one word character. -/
public def splitWordsAux : Nat → List Char → List (List Char)
  | 0, _ => []
  | n + 1, cs =>
    let rest := dropSpaces cs
    match rest with
    | [] => []
    | _ :: _ => takeWord rest :: splitWordsAux n (dropWord rest)

/-- Count query words present among the content words. -/
public def countOverlap : List (List Char) → List (List Char) → Nat
  | [], _ => 0
  | w :: ws, cws =>
    (if cws.contains w then 1 else 0) + countOverlap ws cws

/-- Non-negative scores as numerator/denominator pairs. `Rat`
    arithmetic does not reduce in this kernel (`Rat.mul`/`Rat.inv`
    get stuck, measured on every `decide` of the first model), so the
    model carries fractions explicitly and compares by
    cross-multiplication. Denominators here are always positive:
    content lengths of matched content and word counts of non-empty
    queries. -/
public structure Score where
  num : Nat
  den : Nat

/-- Add two scores: a/c + b/d = (ad + bc)/cd. -/
public def Score.add : Score → Score → Score
  | ⟨a, c⟩, ⟨b, d⟩ => ⟨a * d + b * c, c * d⟩

/-- Multiply two scores: (a/c)(b/d) = ab/cd. -/
public def Score.mul : Score → Score → Score
  | ⟨a, c⟩, ⟨b, d⟩ => ⟨a * b, c * d⟩

/-- Order by cross-multiplication: a/c ≤ b/d ↔ ad ≤ bc. -/
public def Score.le (x y : Score) : Bool :=
  decide (x.num * y.den ≤ y.num * x.den)

/-- Equality by cross-multiplication: a/c = b/d ↔ ad = bc. -/
public def Score.eq (x y : Score) : Bool :=
  decide (x.num * y.den = y.num * x.den)

/-- The relevance cascade over character sequences, with scores as
    exact pairs: exact name 1/1, name contains 9/10, content contains
    capped at 17/20, word overlap capped at 7/10, else 0/1; an empty
    query scores 1/2. The query is taken as given (the caller
    lowercases); the name and content are lowered inside. Float
    rounding of the non-dyadic scores is outside this model: the
    capped tiers return their constants verbatim, so they agree
    exactly, while 9/20 and 7/10-computed agree up to the last bit. -/
public def scoreRelevanceScores (name content query : List Char) : Score :=
  if query == [] then ⟨1, 2⟩
  else
    let lcName := lowerChars name
    let lcContent := lowerChars content
    if lcName == query then ⟨1, 1⟩
    else if isInfixOfChars query lcName then ⟨9, 10⟩
    else if isInfixOfChars query lcContent then
      let density := Score.mk query.length lcContent.length
      let raw := Score.add ⟨1, 2⟩ (Score.mul density ⟨5, 1⟩)
      if Score.le raw ⟨17, 20⟩ then raw else ⟨17, 20⟩
    else
      let qw := splitWordsAux (query.length + 1) query
      let cw := splitWordsAux (lcContent.length + 1) lcContent
      let m := countOverlap qw cw
      if m == 0 then ⟨0, 1⟩
      else
        let raw := Score.add ⟨1, 5⟩ (Score.mul ⟨m, qw.length⟩ ⟨1, 2⟩)
        if Score.le raw ⟨7, 10⟩ then raw else ⟨7, 10⟩

/-- An empty query scores one half. -/
public theorem relevance_empty_scores_half :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['p', 'l', 'a', 'i', 'n'] [])
      ⟨1, 2⟩ = true := by
  decide

/-- An exact name match scores one. -/
public theorem relevance_exact_name_scores_one :
    Score.eq
      (scoreRelevanceScores ['r', 'o', 'l', 'e'] []
        ['r', 'o', 'l', 'e'])
      ⟨1, 1⟩ = true := by
  decide

/-- A name match ignores case: the entry field is lowered inside. -/
public theorem relevance_name_case_insensitive :
    Score.eq
      (scoreRelevanceScores ['R', 'o', 'l', 'e'] []
        ['r', 'o', 'l', 'e'])
      ⟨1, 1⟩ = true := by
  decide

/-- A name containing the query scores nine tenths. -/
public theorem relevance_name_contains_scores :
    Score.eq
      (scoreRelevanceScores ['m', 'y', ' ', 'r', 'o', 'l', 'e'] []
        ['r', 'o', 'l', 'e'])
      ⟨9, 10⟩ = true := by
  decide

/-- A dense content match caps at seventeen twentieths. -/
public theorem relevance_content_dense_caps :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['t', 'y', 'p', 'e', 's', 'c', 'r', 'i', 'p', 't', ' ', 'd', 'e', 'v',
          'e', 'l', 'o', 'p', 'e', 'r']
        ['t', 'y', 'p', 'e', 's', 'c', 'r', 'i', 'p', 't'])
      ⟨17, 20⟩ = true := by
  decide

/-- A sparse content match scores below the cap: density 1/16 gives
    1/2 + 1/16 * 5 = 13/16. -/
public theorem relevance_content_sparse_scores :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['a', 'b', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x',
          'x', 'x']
        ['b'])
      ⟨13, 16⟩ = true := by
  decide

/-- A partial word overlap scores below the word cap: one of two
    words gives 1/5 + 1/2 * 1/2 = 9/20. -/
public theorem relevance_word_partial_scores :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['f', 'o', 'o', ' ', 'b', 'a', 'z']
        ['f', 'o', 'o', ' ', 'b', 'a', 'r'])
      ⟨9, 20⟩ = true := by
  decide

/-- A full word overlap reaches the word cap of seven tenths. -/
public theorem relevance_word_full_caps :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['b', 'a', 'r', ' ', 'f', 'o', 'o', ' ', 'x']
        ['f', 'o', 'o', ' ', 'b', 'a', 'r'])
      ⟨7, 10⟩ = true := by
  decide

/-- No match scores zero. -/
public theorem relevance_no_match_scores_zero :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['p', 'l', 'a', 'i', 'n', ' ', 't', 'e', 'x', 't', ' ', 'h', 'e', 'r',
          'e']
        ['z', 'z', 'z'])
      ⟨0, 1⟩ = true := by
  decide

/-- A mixed-case query misses: the query is not lowered inside, so
    the caller must lowercase. -/
public theorem relevance_mixed_case_query_misses :
    Score.eq
      (scoreRelevanceScores ['n', 'o', 't', 'e']
        ['t', 'y', 'p', 'e', 's', 'c', 'r', 'i', 'p', 't', ' ', 'd', 'e', 'v',
          'e', 'l', 'o', 'p', 'e', 'r']
        ['T', 'y', 'p', 'e', 'S', 'c', 'r', 'i', 'p', 't'])
      ⟨0, 1⟩ = true := by
  decide

public theorem tier_exact_top : Score.le ⟨9, 10⟩ ⟨1, 1⟩ = true := by
  decide

public theorem tier_contains_over_content :
    Score.le ⟨17, 20⟩ ⟨9, 10⟩ = true := by
  decide

public theorem tier_content_over_overlap :
    Score.le ⟨7, 10⟩ ⟨17, 20⟩ = true := by
  decide

public theorem tier_overlap_over_zero :
    Score.le ⟨0, 1⟩ ⟨7, 10⟩ = true := by
  decide

end CaliberMemory
