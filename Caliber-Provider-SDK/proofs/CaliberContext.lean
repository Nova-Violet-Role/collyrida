module

namespace CaliberContext

/-- Abstract message: character count plus system flag. -/
public structure CM where
  chars : Nat
  isSys : Bool
deriving DecidableEq, Repr

/-- Take the first n elements (own recursion). -/
public def takeN : Nat → List α → List α
  | 0, _ => []
  | _ + 1, [] => []
  | n + 1, x :: xs => x :: takeN n xs

/-- Drop the first n elements (own recursion). -/
public def dropF : Nat → List α → List α
  | 0, xs => xs
  | _ + 1, [] => []
  | n + 1, _ :: xs => dropF n xs

public theorem takeN_zero (xs : List α) : takeN 0 xs = [] := by
  rfl

public theorem dropF_zero (xs : List α) : dropF 0 xs = xs := by
  rfl

public theorem takeN_append (x : α) (xs : List α) (n : Nat) :
    takeN (n + 1) (x :: xs) = x :: takeN n xs := by
  rfl

/-- Split head into preserved systems and droppables, in order. -/
public def partitionSys : Bool → List CM → List CM × List CM
  | _, [] => ([], [])
  | keep, m :: rest =>
    let (s, d) := partitionSys keep rest
    if keep && m.isSys then (m :: s, d) else (s, m :: d)

public theorem partition_length (keep : Bool) (xs : List CM) :
    (partitionSys keep xs).1.length + (partitionSys keep xs).2.length =
      xs.length := by
  induction xs with
  | nil => rfl
  | cons m rest ih =>
    simp only [partitionSys]
    by_cases h : (keep && m.isSys) = true <;> simp [h] <;> omega

public theorem partition_keep_sys :
    partitionSys true [{ chars := 4, isSys := true },
      { chars := 8, isSys := false }] =
      ([{ chars := 4, isSys := true }], [{ chars := 8, isSys := false }]) := by
  decide

public theorem partition_drop_sys :
    partitionSys false [{ chars := 4, isSys := true },
      { chars := 8, isSys := false }] =
      ([], [{ chars := 4, isSys := true }, { chars := 8, isSys := false }]) := by
  decide

/-- Character total. -/
public def sumChars : List CM → Nat
  | [] => 0
  | m :: rest => m.chars + sumChars rest

/-- Default char-based estimate: ceiling division by four. -/
public def est (ms : List CM) : Nat := (sumChars ms + 3) / 4

public theorem est_nil : est [] = 0 := by
  decide

public theorem est_single : est [{ chars := 8, isSys := false }] = 2 := by
  decide

/-- Drop-front search with fuel. -/
public def findDropAux : Nat → Nat → List CM → List CM → List CM → Nat → Nat
  | 0, d, _, _, _, _ => d
  | fuel + 1, d, sys, drop, tail, mx =>
    if est (sys ++ dropF d drop ++ tail) ≤ mx then d
    else findDropAux fuel (d + 1) sys drop tail mx

public def findDrop (sys drop tail : List CM) (mx : Nat) : Nat :=
  findDropAux drop.length 0 sys drop tail mx

public theorem findDropAux_le : ∀ (fuel d : Nat) (sys drop tail : List CM)
    (mx : Nat), findDropAux fuel d sys drop tail mx ≤ d + fuel := by
  intro fuel
  induction fuel with
  | zero =>
    intro d sys drop tail mx
    simp [findDropAux]
  | succ f ih =>
    intro d sys drop tail mx
    simp only [findDropAux]
    split
    · omega
    · have := ih (d + 1) sys drop tail mx
      omega

public theorem findDrop_le_length (sys drop tail : List CM) (mx : Nat) :
    findDrop sys drop tail mx ≤ drop.length := by
  have := findDropAux_le drop.length 0 sys drop tail mx
  simpa [findDrop] using this

public theorem findDrop_fits_zero (sys drop tail : List CM) (mx : Nat)
    (h : est (sys ++ drop ++ tail) ≤ mx) :
    findDrop sys drop tail mx = 0 := by
  cases drop with
  | nil => rfl
  | cons m rest =>
    have h2 : est (sys ++ dropF 0 (m :: rest) ++ tail) ≤ mx := by
      simp only [dropF_zero]
      exact h
    simp only [findDrop, List.length_cons, findDropAux]
    split
    · rfl
    · rename_i hneg
      exact (hneg h2).elim

public theorem findDrop_all :
    findDrop [] [{ chars := 400, isSys := false }] [] 1 = 1 := by
  decide

/-- The full prune assembly. -/
public def pruneLean (msgs : List CM) (keepSys : Bool) (preserveN max : Nat) :
    List CM :=
  let splitAt := msgs.length - preserveN
  let head := takeN splitAt msgs
  let tail := dropF splitAt msgs
  let (sys, drop) := partitionSys keepSys head
  let d := findDrop sys drop tail max
  sys ++ dropF d drop ++ tail

public theorem prune_system_concrete :
    pruneLean
      [{ chars := 4, isSys := true }, { chars := 400, isSys := false },
        { chars := 4, isSys := false }]
      true 1 30 =
      [{ chars := 4, isSys := true }, { chars := 4, isSys := false }] := by
  decide

/-- Compactor split lengths. -/
public def splitLen (len n : Nat) : Nat := if len ≤ n then 0 else len - n

public def keepLen (len n : Nat) : Nat := if len ≤ n then len else n

public theorem splitLen_short (len n : Nat) (h : len ≤ n) :
    splitLen len n = 0 := by
  simp [splitLen, h]

public theorem splitLen_long (len n : Nat) (h : n < len) :
    splitLen len n = len - n := by
  have hle : ¬ len ≤ n := by omega
  simp [splitLen, hle]

public theorem split_add_keep (len n : Nat) :
    splitLen len n + keepLen len n = len := by
  by_cases h : len ≤ n
  · simp [splitLen, keepLen, h]
  · have hle : ¬ len ≤ n := by omega
    simp [splitLen, keepLen, hle]
    omega

/-- Result length after LLM compaction: short passes through. -/
public def compactLen (len n : Nat) : Nat :=
  if len ≤ n then len else 1 + n

public theorem compactLen_short (len n : Nat) (h : len ≤ n) :
    compactLen len n = len := by
  simp [compactLen, h]

public theorem compactLen_long (len n : Nat) (h : n < len) :
    compactLen len n = 1 + n := by
  have hle : ¬ len ≤ n := by omega
  simp [compactLen, hle]

/-- Abstract transcript messages. -/
public inductive TM where
  | usr : List Char → TM
  | sys : List Char → TM
  | asst : List (List Char) → TM
  | tool : List Char → TM
deriving DecidableEq

public def joinChars : List (List Char) → List Char
  | [] => []
  | s :: rest => s ++ joinChars rest

public def lineOf : TM → List Char
  | .usr s => ['u', 's', 'e', 'r', ':', ' '] ++ s
  | .sys s => ['s', 'y', 's', 't', 'e', 'm', ':', ' '] ++ s
  | .asst parts => ['A', 's', 's', 'i', 's', 't', 'a', 'n', 't', ':', ' '] ++
      joinChars parts
  | .tool s => ['t', 'o', 'o', 'l', ':', ' '] ++ s

public def joinLines : List (List Char) → List Char
  | [] => []
  | [l] => l
  | l :: rest => l ++ ['\n'] ++ joinLines rest

public def transcriptLean (ms : List TM) : List Char :=
  joinLines (ms.map lineOf)

public theorem line_user (s : List Char) :
    lineOf (.usr s) = ['u', 's', 'e', 'r', ':', ' '] ++ s := by
  rfl

public theorem line_asst_single (s : List Char) :
    lineOf (.asst [s]) =
      ['A', 's', 's', 'i', 's', 't', 'a', 'n', 't', ':', ' '] ++ s := by
  simp [lineOf, joinChars]

public theorem transcript_two :
    transcriptLean [.usr ['a'], .usr ['b']] =
      ['u', 's', 'e', 'r', ':', ' ', 'a', '\n', 'u', 's', 'e', 'r', ':', ' ',
        'b'] := by
  decide

/-- Streaming-compactor inner choice. -/
public inductive SMode where
  | passthrough
  | reuseSummary
  | summarizeNew
deriving DecidableEq

public def streamingMode (hasSummary : Bool) (newCount threshold : Nat) : SMode :=
  if newCount < threshold then
    if hasSummary then .reuseSummary else .passthrough
  else .summarizeNew

public theorem mode_below_none (c t : Nat) (h : c < t) :
    streamingMode false c t = .passthrough := by
  simp [streamingMode, h]

public theorem mode_below_summary (c t : Nat) (h : c < t) :
    streamingMode true c t = .reuseSummary := by
  simp [streamingMode, h]

public theorem mode_at_threshold (t : Nat) (b : Bool) :
    streamingMode b t t = .summarizeNew := by
  simp [streamingMode]

/-- Sweep: split plus keep recombines on sampled lengths. -/
public def sweepPairs : List (Nat × Nat) :=
  [(0, 0), (0, 2), (2, 0), (2, 2), (3, 1), (1, 3), (4, 4), (5, 2)]

public def sweepOk : Bool :=
  sweepPairs.all fun (len, n) => (splitLen len n + keepLen len n) == len

#eval sweepPairs.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

/-- Drop the first k entries (the unsummarized slice width). -/
public def dropNat : Nat → List α → List α
  | 0, xs => xs
  | _ + 1, [] => []
  | n + 1, _ :: xs => dropNat n xs

/-- Dropping k entries shrinks length by exactly k, clamped. -/
public theorem dropNat_length (k : Nat) (xs : List α) :
    (dropNat k xs).length = xs.length - k := by
  induction k generalizing xs with
  | zero => simp [dropNat]
  | succ k ih =>
    cases xs with
    | nil => simp [dropNat]
    | cons _ ys => simp [dropNat, ih, Nat.succ_sub_succ]

/-- Preserving zero keeps nothing (the preserveLastN 0 fix). -/
public theorem keepLen_zero (len : Nat) : keepLen len 0 = 0 := by
  cases len <;> simp [keepLen]

end CaliberContext
