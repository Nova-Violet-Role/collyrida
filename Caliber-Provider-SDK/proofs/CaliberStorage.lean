module

namespace CaliberStorage

/-- A stored record: opaque key plus payload. Keys arrive already
    slugged: slug computation is CaliberSlug's proven territory, and
    taking keys opaque keeps this root free of a third
    lowercase-table copy. -/
public structure SRec where
  key : List Char
  name : List Char
  content : List Char
deriving DecidableEq

/-- A store is a record list with unique keys. -/
public abbrev Store := List SRec

/-- Look a key up. -/
public def storeRead : Store → List Char → Option SRec
  | [], _ => none
  | r :: rs, k => if r.key == k then some r else storeRead rs k

/-- Write a record, replacing any same-key entry. -/
public def storeWrite : Store → SRec → Store
  | [], r => [r]
  | s :: ss, r => if s.key == r.key then r :: ss else s :: storeWrite ss r

/-- Delete a key. -/
public def storeDelete : Store → List Char → Store
  | [], _ => []
  | s :: ss, k =>
    if s.key == k then storeDelete ss k else s :: storeDelete ss k

/-- Reading back a written key finds its record. -/
public theorem read_after_write_finds :
    storeRead (storeWrite [] ⟨['a'], ['A'], ['x']⟩) ['a'] =
      some ⟨['a'], ['A'], ['x']⟩ := by
  decide

/-- Reading an empty store misses. -/
public theorem read_empty_misses :
    storeRead ([] : Store) ['a'] = none := by
  decide

/-- Reading under any other key misses: the wrong-key shape that
    the raw-name lookups had before the slug fix. -/
public theorem read_other_key_misses :
    storeRead [⟨['a'], ['A'], ['x']⟩] ['b'] = none := by
  decide

/-- Writing under an existing key replaces its payload. -/
public theorem write_replaces :
    storeRead
      (storeWrite [⟨['a'], ['A'], ['x']⟩] ⟨['a'], ['A'], ['y']⟩)
      ['a'] = some ⟨['a'], ['A'], ['y']⟩ := by
  decide

/-- Writing under a new key keeps the old records. -/
public theorem write_keeps_others :
    storeRead
      (storeWrite [⟨['a'], ['A'], ['x']⟩] ⟨['b'], ['B'], ['y']⟩)
      ['a'] = some ⟨['a'], ['A'], ['x']⟩ := by
  decide

/-- Deleting a key removes its record. -/
public theorem delete_removes :
    storeRead (storeDelete [⟨['a'], ['A'], ['x']⟩] ['a']) ['a'] =
      none := by
  decide

/-- Deleting one key keeps the other records. -/
public theorem delete_keeps_others :
    storeRead
      (storeDelete [⟨['a'], ['A'], ['x']⟩, ⟨['b'], ['B'], ['y']⟩]
        ['a'])
      ['b'] = some ⟨['b'], ['B'], ['y']⟩ := by
  decide

/-- Deleting from an empty store is a no-op. -/
public theorem delete_empty_noop :
    storeDelete ([] : Store) ['a'] = [] := by
  decide

end CaliberStorage
