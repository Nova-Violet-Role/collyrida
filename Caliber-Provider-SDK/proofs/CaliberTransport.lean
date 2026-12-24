module

namespace CaliberTransport

/-- Drop leading whitespace (space, tab, CR — TS trim semantics). -/
public def dropLeading : List Char → List Char
  | ' ' :: cs => dropLeading cs
  | '\t' :: cs => dropLeading cs
  | '\r' :: cs => dropLeading cs
  | cs => cs

/-- Trim spaces on both ends. -/
public def trimSpaces (cs : List Char) : List Char :=
  List.reverse (dropLeading (List.reverse (dropLeading cs)))

/-- Strip the data prefix, if present: "data:" plus one optional
    space (RR-10), mirroring the TS parser. -/
public def dropDataPrefix : List Char → Option (List Char)
  | 'd' :: 'a' :: 't' :: 'a' :: ':' :: ' ' :: rest => some rest
  | 'd' :: 'a' :: 't' :: 'a' :: ':' :: rest => some rest
  | _ => none

/-- Classify one SSE line: payload or skip. -/
public def sseLine (line : List Char) : Option (List Char) :=
  match dropDataPrefix line with
  | none => none
  | some payload =>
    let t := trimSpaces payload
    if t = ['[', 'D', 'O', 'N', 'E', ']'] then none else some t

/-- Push one character: newline completes the current line. -/
public def pushChar
    : List (List Char) × List Char → Char →
      List (List Char) × List Char
  | (lines, cur), '\n' => (lines ++ [cur], [])
  | (lines, cur), c => (lines, cur ++ [c])

/-- Feed a chunk: complete lines plus the carried fragment. -/
public def feedLine
    : List (List Char) × List Char → List Char →
      List (List Char) × List Char
  | st, chunk => chunk.foldl pushChar st

/-- The single-iteration latch. -/
public inductive SLatch where
  | fresh
  | used
deriving DecidableEq

/-- Opening an iterator consumes freshness; used throws. -/
public def openIter : SLatch → Option SLatch
  | .fresh => some .used
  | .used => none

/-- Finish reasons. -/
public inductive FReason where
  | stop
  | toolCalls
  | length
  | error
deriving DecidableEq

/-- Stream events that matter to resolution. -/
public inductive SEv where
  | other
  | finish (reason : FReason) (input : Nat) (output : Nat)
deriving DecidableEq

/-- Resolve usage and reason: the first finish wins, silence
    falls back to zeros and error. -/
public def resolveEnd : List SEv → (Nat × Nat) × FReason
  | [] => ((0, 0), .error)
  | .other :: rest => resolveEnd rest
  | .finish r i o :: _ => ((i, o), r)

/-- A data line yields its payload. -/
public theorem sse_data_line :
    sseLine ['d', 'a', 't', 'a', ':', ' ',
        '{', '"', 'a', '"', ':', '1', '}'] =
      some ['{', '"', 'a', '"', ':', '1', '}'] := by
  decide

/-- The done marker is skipped. -/
public theorem sse_done_skipped :
    sseLine ['d', 'a', 't', 'a', ':', ' ', '[', 'D', 'O', 'N',
        'E', ']'] = none := by
  decide

/-- Comments are skipped. -/
public theorem sse_comment_skipped :
    sseLine [':', ' ', 'c'] = none := by
  decide

/-- Non-data lines are skipped. -/
public theorem sse_event_skipped :
    sseLine ['e', 'v', 'e', 'n', 't', ':', ' ', 'p'] = none := by
  decide

/-- Payload whitespace is trimmed. -/
public theorem sse_trims :
    sseLine ['d', 'a', 't', 'a', ':', ' ', ' ', ' ',
        '{', 'x', '}', ' ', ' '] =
      some ['{', 'x', '}'] := by
  decide

/-- A chunk without newline stays in the buffer. -/
public theorem feed_carry :
    feedLine ([], []) ['d', 'a', 't', 'a', ':', ' ', '{'] =
      ([], ['d', 'a', 't', 'a', ':', ' ', '{']) := by
  decide

/-- The next chunk completes the carried line. -/
public theorem feed_complete :
    feedLine ([], ['d', 'a', 't', 'a', ':', ' ', '{'])
        ['a', '}', '\n'] =
      ([['d', 'a', 't', 'a', ':', ' ', '{', 'a', '}']], []) := by
  decide

/-- One newline terminates a line. -/
public theorem feed_single_newline :
    feedLine ([], []) ['d', 'a', 't', 'a', ':', ' ', 'x',
        '\n'] =
      ([['d', 'a', 't', 'a', ':', ' ', 'x']], []) := by
  decide

/-- A fresh stream opens once. -/
public theorem latch_fresh_opens :
    openIter .fresh = some .used := by
  decide

/-- A used stream refuses to open. -/
public theorem latch_used_throws :
    openIter .used = none := by
  decide

/-- The finish event resolves usage and reason. -/
public theorem resolve_finish :
    resolveEnd [.other, .finish .stop 50 20] =
      ((50, 20), .stop) := by
  decide

/-- Silence resolves to zeros and error. -/
public theorem resolve_fallback :
    resolveEnd [.other] = ((0, 0), .error) := by
  decide

/-- The first finish wins. -/
public theorem resolve_first_wins :
    resolveEnd [.finish .stop 1 1, .finish .length 9 9] =
      ((1, 1), .stop) := by
  decide

/-- Flush the carried fragment as a final line at EOF (RR-10). -/
public def flushBuffer : List (List Char) × List Char → List (List Char)
  | (lines, []) => lines
  | (lines, cur) => lines ++ [cur]

/-- Whole-stream events: feed one chunk, flush, classify. -/
public def sseEventsOf (chunk : List Char) : List (List Char) :=
  (flushBuffer (feedLine ([], []) chunk)).filterMap sseLine

/-- `data:` without a following space still parses. -/
public theorem sse_no_space :
    sseLine ['d', 'a', 't', 'a', ':', '{', '"', 'a', '"', ':', '1', '}'] =
      some ['{', '"', 'a', '"', ':', '1', '}'] := by
  decide

/-- An unterminated final line is flushed at EOF. -/
public theorem sse_flush_unterminated :
    sseEventsOf ['d', 'a', 't', 'a', ':', ' ', '{', '"', 'a', '"', ':', '1', '}'] =
      [['{', '"', 'a', '"', ':', '1', '}']] := by
  decide

/-- A CR before the newline trims away (CRLF endings). -/
public theorem sse_crlf_trims :
    sseLine ['d', 'a', 't', 'a', ':', ' ', '{', '"', 'a', '"', ':', '1', '}', '\r'] =
      some ['{', '"', 'a', '"', ':', '1', '}'] := by
  decide

/-- Splitting the stream inside the prefix changes nothing. -/
public theorem sse_split_prefix :
    flushBuffer (feedLine (feedLine ([], [])
        ['d', 'a', 't'])
      ['a', ':', ' ', '{', '"', 'a', '"', ':', '1', '}', '\n']) =
    flushBuffer (feedLine ([], [])
      ['d', 'a', 't', 'a', ':', ' ', '{', '"', 'a', '"', ':', '1', '}', '\n']) := by
  decide

end CaliberTransport
