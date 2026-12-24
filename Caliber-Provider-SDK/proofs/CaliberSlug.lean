module

namespace CaliberSlug

/-- ASCII lowercase over one character, by explicit table: the
    kernel-computable form of the lowering `slugOf` applies.
    Self-contained per root: the same table lives in `CaliberMemory`,
    and the rule of three keeps the second copy inline. -/
public def toLowerChar : Char → Char
  | 'A' => 'a' | 'B' => 'b' | 'C' => 'c' | 'D' => 'd' | 'E' => 'e'
  | 'F' => 'f' | 'G' => 'g' | 'H' => 'h' | 'I' => 'i' | 'J' => 'j'
  | 'K' => 'k' | 'L' => 'l' | 'M' => 'm' | 'N' => 'n' | 'O' => 'o'
  | 'P' => 'p' | 'Q' => 'q' | 'R' => 'r' | 'S' => 's' | 'T' => 't'
  | 'U' => 'u' | 'V' => 'v' | 'W' => 'w' | 'X' => 'x' | 'Y' => 'y'
  | 'Z' => 'z'
  | c => c

/-- The whitespace a slug run breaks on: space, tab, newline,
    carriage return, form feed, vertical tab. The original splits on
    `/\s+/`, which also covers unicode spaces; those are outside
    this model. -/
public def isSlugSpace : Char → Bool
  | ' ' => true | '\t' => true | '\n' => true | '\r' => true
  | '\u000c' => true | '\u000b' => true
  | _ => false

/-- Slug a character sequence, collapsing each whitespace run to one
    hyphen and lowering every other character. The flag records
    whether the previous character was whitespace. -/
public def slugCharsAux : List Char → Bool → List Char
  | [], _ => []
  | c :: cs, prevSpace =>
    if isSlugSpace c then
      if prevSpace then slugCharsAux cs true
      else '-' :: slugCharsAux cs true
    else toLowerChar c :: slugCharsAux cs false

/-- Slug a name: lowercase plus whitespace-runs-to-hyphens, with no
    trimming, exactly the shared transform the memory tools agree
    on. -/
public def slugChars (cs : List Char) : List Char :=
  slugCharsAux cs false

/-- Lowercases the name. -/
public theorem slug_lowercases :
    slugChars ['R', 'o', 'l', 'e'] = ['r', 'o', 'l', 'e'] := by
  decide

/-- Turns a space run into one hyphen. -/
public theorem slug_space_run :
    slugChars ['m', 'y', ' ', ' ', 'r', 'o', 'l', 'e'] =
      ['m', 'y', '-', 'r', 'o', 'l', 'e'] := by
  decide

/-- Turns tabs and newlines into hyphens. -/
public theorem slug_tabs_newlines :
    slugChars ['a', '\t', 'b', '\n', 'c'] =
      ['a', '-', 'b', '-', 'c'] := by
  decide

/-- Leaves an already-slug name alone. -/
public theorem slug_already :
    slugChars ['m', 'y', '-', 'r', 'o', 'l', 'e', '2'] =
      ['m', 'y', '-', 'r', 'o', 'l', 'e', '2'] := by
  decide

/-- Keeps edge whitespace as hyphens without trimming. -/
public theorem slug_edge_kept :
    slugChars [' ', 'A', ' '] = ['-', 'a', '-'] := by
  decide

/-- Maps empty to empty. -/
public theorem slug_empty :
    slugChars [] = [] := by
  decide

/-- Lowercases before hyphenating mixed input. -/
public theorem slug_mixed :
    slugChars ['M', 'y', ' ', ' ', 'R', 'o', 'l', 'e', '\t', 'X'] =
      ['m', 'y', '-', 'r', 'o', 'l', 'e', '-', 'x'] := by
  decide

public inductive MigClass where
  | already
  | migrateTo : List Char → MigClass
  | collision : List Char → MigClass
  | noName
deriving DecidableEq, Repr

/-- Migration classification for one stored record: already-slug ids stay,
    legacy raw-name ids migrate to their slug, slug targets already taken
    collide (never overwritten), nameless records skip. -/
public def classifyMig (existing : List (List Char)) (id : List Char)
    (name : Option (List Char)) : MigClass :=
  match name with
  | none => .noName
  | some n =>
    let target := slugChars n
    if id == target then .already
    else if existing.any (· == target) then .collision target
    else .migrateTo target

public theorem classify_already :
    classifyMig [['m', 'y', '-', 'r', 'o', 'l', 'e']]
        ['m', 'y', '-', 'r', 'o', 'l', 'e']
        (some ['M', 'y', ' ', 'R', 'o', 'l', 'e']) = .already := by
  decide

public theorem classify_legacy :
    classifyMig [['M', 'y', ' ', 'R', 'o', 'l', 'e']]
        ['M', 'y', ' ', 'R', 'o', 'l', 'e']
        (some ['M', 'y', ' ', 'R', 'o', 'l', 'e']) =
      .migrateTo ['m', 'y', '-', 'r', 'o', 'l', 'e'] := by
  decide

public theorem classify_collision :
    classifyMig [['M', 'y', ' ', 'R', 'o', 'l', 'e'], ['m', 'y', '-', 'r', 'o', 'l', 'e']]
        ['M', 'y', ' ', 'R', 'o', 'l', 'e']
        (some ['M', 'y', ' ', 'R', 'o', 'l', 'e']) =
      .collision ['m', 'y', '-', 'r', 'o', 'l', 'e'] := by
  decide

public theorem classify_no_name (existing : List (List Char)) (id : List Char) :
    classifyMig existing id none = .noName := by
  rfl

/-- Sweep: classification over the four record shapes. -/
public def sweepCases :
    List (List (List Char) × List Char × Option (List Char)) :=
  [ ([['m', 'y', '-', 'r', 'o', 'l', 'e']],
     ['m', 'y', '-', 'r', 'o', 'l', 'e'],
     some ['M', 'y', ' ', 'R', 'o', 'l', 'e']),
    ([['M', 'y', ' ', 'R', 'o', 'l', 'e']],
     ['M', 'y', ' ', 'R', 'o', 'l', 'e'],
     some ['M', 'y', ' ', 'R', 'o', 'l', 'e']),
    ([['M', 'y', ' ', 'R', 'o', 'l', 'e'], ['m', 'y', '-', 'r', 'o', 'l', 'e']],
     ['M', 'y', ' ', 'R', 'o', 'l', 'e'],
     some ['M', 'y', ' ', 'R', 'o', 'l', 'e']),
    ([['o', 'r', 'p', 'h', 'a', 'n']], ['o', 'r', 'p', 'h', 'a', 'n'], none) ]

#eval sweepCases.map fun (ex, id, name) => classifyMig ex id name

public theorem sweep_holds :
    sweepCases.map (fun (ex, id, name) => classifyMig ex id name) =
      [.already,
       .migrateTo ['m', 'y', '-', 'r', 'o', 'l', 'e'],
       .collision ['m', 'y', '-', 'r', 'o', 'l', 'e'],
       .noName] := by
  decide

end CaliberSlug
