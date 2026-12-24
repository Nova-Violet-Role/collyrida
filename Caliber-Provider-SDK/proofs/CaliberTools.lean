module

namespace CaliberTools

/-- Before-behaviors: continue, block, or replace args. -/
public inductive MWB where
  | cont
  | block (reason : Nat)
  | modify (args : Nat)
deriving DecidableEq

/-- Before outcomes. -/
public inductive BOut where
  | cont
  | blk (reason : Nat)
  | mod (args : Nat)
deriving DecidableEq

/-- The before chain: first block wins, replacements thread
    through, any modify marks the run modified. -/
public def runBeforeMW : List MWB → Nat → Bool → BOut
  | [], args, true => .mod args
  | [], _args, false => .cont
  | .cont :: rest, args, m => runBeforeMW rest args m
  | .block r :: _, _, _ => .blk r
  | .modify a :: rest, _, _ => runBeforeMW rest a true

public def runBefore (mws : List MWB) (init : Nat) : BOut :=
  runBeforeMW mws init false

/-- Empty chain continues. -/
public theorem before_empty :
    runBefore [] 7 = .cont := by
  decide

/-- The first block wins and later middlewares never run. -/
public theorem before_first_block :
    runBefore [.block 3, .modify 9] 7 = .blk 3 := by
  decide

/-- Replacements thread through in order. -/
public theorem before_accumulate :
    runBefore [.modify 1, .modify 2] 0 = .mod 2 := by
  decide

/-- Any modify marks the run, even with equal content. -/
public theorem before_modify_seen :
    runBefore [.modify 5] 5 = .mod 5 := by
  decide

/-- All continue means continue. -/
public theorem before_all_cont :
    runBefore [.cont, .cont] 7 = .cont := by
  decide

/-- A block beats an earlier modify. -/
public theorem before_block_after_modify :
    runBefore [.modify 1, .block 4] 0 = .blk 4 := by
  decide

/-- After-behaviors: skip or append a tag. -/
public inductive MWA where
  | skip
  | add (tag : Nat)
deriving DecidableEq

/-- The after chain: transforms compose in order. -/
public def runAfterMW : List MWA → List Nat → List Nat
  | [], res => res
  | .skip :: rest, res => runAfterMW rest res
  | .add t :: rest, res => runAfterMW rest (res ++ [t])

/-- Empty chain keeps the result. -/
public theorem after_empty :
    runAfterMW [] [0] = [0] := by
  decide

/-- Transforms apply in order. -/
public theorem after_chain :
    runAfterMW [.add 1, .add 2] [0] = [0, 1, 2] := by
  decide

/-- Skips vanish from the middle. -/
public theorem after_skip :
    runAfterMW [.add 1, .skip, .add 2] [0] =
      [0, 1, 2] := by
  decide

/-- A registry entry: opaque name plus defer flag. -/
public structure TEntry where
  name : Nat
  defer : Bool
deriving DecidableEq

/-- Membership by name. -/
public def tmem : List TEntry → Nat → Bool
  | [], _ => false
  | e :: rest, n => (e.name == n) || tmem rest n

/-- Lookup by name. -/
public def tget : List TEntry → Nat → Option TEntry
  | [], _ => none
  | e :: rest, n => if e.name == n then some e else tget rest n

/-- Register: duplicates are refused, the first entry stays. -/
public def tregister
    : List TEntry → TEntry → List TEntry × Bool
  | store, e =>
    if tmem store e.name then (store, true)
    else (store ++ [e], false)

/-- Defer partition. -/
public def tdeferred (store : List TEntry) : List TEntry :=
  store.filter (·.defer)

public def tnonDeferred (store : List TEntry) : List TEntry :=
  store.filter (fun e => !e.defer)

/-- Register then get finds the entry. -/
public theorem reg_get :
    tget (tregister [] ⟨3, false⟩).1 3 =
      some ⟨3, false⟩ := by
  decide

/-- Double registration refuses and keeps the first. -/
public theorem reg_dup :
    tregister (tregister [] ⟨3, false⟩).1 ⟨3, true⟩ =
      ([⟨3, false⟩], true) := by
  decide

/-- Missing names find nothing. -/
public theorem reg_miss :
    tget (tregister [] ⟨3, false⟩).1 9 = none := by
  decide

/-- The defer partition splits the store. -/
public theorem reg_defer_split :
    let s := (tregister (tregister [] ⟨1, false⟩).1
      ⟨2, true⟩).1
    (tdeferred s).map (·.name) = [2] ∧
      (tnonDeferred s).map (·.name) = [1] := by
  decide

/-- No deferred tools means an empty deferred list. -/
public theorem reg_defer_none :
    let s := (tregister [] ⟨1, false⟩).1
    tdeferred s = [] ∧ tnonDeferred s = [⟨1, false⟩] := by
  decide

/-- One call's outcome kind in a batch (RR-12): ran, blocked by
    middleware, errored, or not found. -/
public inductive CO where
  | okC
  | blockC
  | errC
  | missC
deriving DecidableEq

/-- The batch blocked flag: set only by a blocked call; errors and
    misses never set it. -/
public def batchBlocked : List CO → Bool
  | [] => false
  | .blockC :: _ => true
  | _ :: rest => batchBlocked rest

/-- A blocked call sets the batch flag. -/
public theorem batch_blocked_any :
    batchBlocked [.okC, .blockC] = true := by
  decide

/-- Errors and misses alone never set the batch flag. -/
public theorem batch_blocked_errors_only :
    batchBlocked [.okC, .errC, .missC] = false := by
  decide

/-- Consumer lookup by call id is completion-order insensitive:
    a completion-ordered entry list still resolves each id. -/
public theorem batch_lookup_perm :
    tget [⟨2, false⟩, ⟨1, false⟩] 1 = some ⟨1, false⟩ ∧
    tget [⟨2, false⟩, ⟨1, false⟩] 2 = some ⟨2, false⟩ := by
  decide

end CaliberTools
