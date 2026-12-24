module

namespace CaliberFold

/-- Message roles for folding. -/
public inductive MRole where
  | sys
  | user
  | asst
  | tool
deriving DecidableEq

/-- A history message: role plus content. -/
public structure HistMsg where
  role : MRole
  content : List Char
deriving DecidableEq

/-- Collect system contents in order. -/
public def collectSys : List HistMsg → List (List Char)
  | [] => []
  | ⟨.sys, c⟩ :: rest => c :: collectSys rest
  | _ :: rest => collectSys rest

/-- Join with blank lines. -/
public def joinBlank : List (List Char) → List Char
  | [] => []
  | [x] => x
  | x :: xs => x ++ ['\n', '\n'] ++ joinBlank xs

/-- True when every character is ASCII whitespace (space, tab,
    newline, CR) — the model mirror of TS `trim()` emptiness. -/
public def isBlank : List Char → Bool
  | [] => true
  | c :: cs =>
    (c == ' ' || c == '\t' || c == '\n' || c == '\r') && isBlank cs

/-- Fold: prompt first, then systems in order, blank parts skipped,
    nothing when all blank. -/
public def foldSystem
    : List Char → List HistMsg → Option (List Char)
  | prompt, msgs =>
    let parts :=
      (prompt :: collectSys msgs).filter (fun p => !isBlank p)
    match parts with
    | [] => none
    | _ => some (joinBlank parts)

/-- A lone prompt folds to itself. -/
public theorem fold_prompt_only :
    foldSystem ['B', 'a', 's', 'e'] [] =
      some ['B', 'a', 's', 'e'] := by
  decide

/-- History systems join after the prompt in order. -/
public theorem fold_history_order :
    foldSystem ['B']
        [⟨.sys, ['S', '1']⟩, ⟨.user, ['h', 'i']⟩,
          ⟨.sys, ['S', '2']⟩] =
      some ['B', '\n', '\n', 'S', '1', '\n', '\n', 'S',
        '2'] := by
  decide

/-- An empty prompt leaves history only. -/
public theorem fold_empty_prompt :
    foldSystem [] [⟨.sys, ['S', '1']⟩] =
      some ['S', '1'] := by
  decide

/-- Nothing to fold means no system field. -/
public theorem fold_all_empty :
    foldSystem [] [⟨.user, ['h', 'i']⟩] = none := by
  decide

/-- Empty strings are skipped. -/
public theorem fold_skips_empties :
    foldSystem [] [⟨.sys, []⟩, ⟨.sys, ['S']⟩] =
      some ['S'] := by
  decide

/-- Whitespace-only parts are skipped (RR-11). -/
public theorem fold_skips_whitespace :
    foldSystem [' ', ' '] [⟨.sys, ['S']⟩, ⟨.sys, ['\t', '\n']⟩] =
      some ['S'] := by
  decide

/-- All-whitespace folds to no system field. -/
public theorem fold_all_whitespace_none :
    foldSystem [' '] [⟨.sys, [' ', ' ']⟩] = none := by
  decide

/-- Surviving parts keep their inner whitespace untrimmed. -/
public theorem fold_keeps_inner_whitespace :
    foldSystem [] [⟨.sys, [' ', 'S', ' ']⟩] =
      some [' ', 'S', ' '] := by
  decide

/-- Join length at scale: parts plus two separators per join. -/
public theorem fold_join_length :
    (joinBlank [['a'], ['b', 'b'], ['c']]).length = 8 := by
  decide

/-- User content parts. -/
public inductive UContent where
  | text (t : List Char)
  | image (url : List Char)
deriving DecidableEq

/-- User input: a string or an array. -/
public inductive UIn where
  | str (s : List Char)
  | arr (parts : List UContent)
deriving DecidableEq

/-- Anthropic content blocks. -/
public inductive ABlock where
  | atext (t : List Char)
  | aimage (url : List Char)
deriving DecidableEq

/-- Map user input to blocks. -/
public def mapUser : UIn → List ABlock
  | .str s => [.atext s]
  | .arr ps =>
    ps.map fun
      | .text t => .atext t
      | .image u => .aimage u

/-- A string maps to one text block. -/
public theorem blocks_string :
    mapUser (.str ['h', 'i']) = [.atext ['h', 'i']] := by
  decide

/-- An array maps element-wise. -/
public theorem blocks_array :
    mapUser (.arr [.text ['a'], .text ['b']]) =
      [.atext ['a'], .atext ['b']] := by
  decide

/-- An image maps to a url-source block. -/
public theorem blocks_image :
    mapUser (.arr [.image ['u']]) = [.aimage ['u']] := by
  decide

/-- Thinking wire inputs. -/
public inductive TWire where
  | tstart (idx : Nat)
  | rstart (idx : Nat)
  | tdelta (idx : Nat) (text : List Char)
  | tstop (idx : Nat)
deriving DecidableEq

/-- Thinking outputs. -/
public inductive TOut where
  | rdelta (text : List Char)
  | rdone (text : List Char)
deriving DecidableEq

/-- Association helpers over the pending list. -/
public def tget : List (Nat × List Char) → Nat → List Char
  | [], _ => []
  | (j, t) :: rest, i => if i == j then t else tget rest i

public def tset
    : List (Nat × List Char) → Nat → List Char →
      List (Nat × List Char)
  | [], i, t => [(i, t)]
  | (j, u) :: rest, i, t =>
    if i == j then (i, t) :: rest
    else (j, u) :: tset rest i t

public def tdel
    : List (Nat × List Char) → Nat → List (Nat × List Char)
  | [], _ => []
  | (j, u) :: rest, i =>
    if i == j then rest else (j, u) :: tdel rest i

public def theld : List (Nat × List Char) → Nat → Bool
  | [], _ => false
  | (j, _) :: rest, i => (i == j) || theld rest i

/-- One wire input: starts open entries, deltas accumulate and
    emit, stops complete held entries, redacted opens nothing. -/
public def applyTWire
    : List (Nat × List Char) → TWire →
      List (Nat × List Char) × List TOut
  | pend, .tstart i => ((i, []) :: pend, [])
  | pend, .rstart _ => (pend, [])
  | pend, .tdelta i t =>
    (tset pend i (tget pend i ++ t), [.rdelta t])
  | pend, .tstop i =>
    if theld pend i then (tdel pend i, [.rdone (tget pend i)])
    else (pend, [])

/-- A script of wire inputs. -/
public def runT
    : List (Nat × List Char) → List TWire → List TOut →
      List (Nat × List Char) × List TOut
  | pend, [], outs => (pend, outs)
  | pend, w :: ws, outs =>
    let (pend2, o2) := applyTWire pend w
    runT pend2 ws (outs ++ o2)

/-- Deltas emit and accumulate. -/
public theorem think_deltas :
    runT [] [.tstart 0, .tdelta 0 ['A'], .tdelta 0 ['B']]
        [] =
      ([(0, ['A', 'B'])],
        [.rdelta ['A'], .rdelta ['B']]) := by
  decide

/-- Stops complete with the accumulated text. -/
public theorem think_completed :
    runT [] [.tstart 0, .tdelta 0 ['A'], .tdelta 0 ['B'],
          .tstop 0] [] =
      ([], [.rdelta ['A'], .rdelta ['B'],
        .rdone ['A', 'B']]) := by
  decide

/-- Redacted blocks emit nothing. -/
public theorem think_redacted :
    runT [] [.rstart 0, .tstop 0] [] = ([], []) := by
  decide

end CaliberFold
