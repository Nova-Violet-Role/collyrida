module

namespace CaliberChatReducer

/-- Chat and phase markers. -/
public inductive CStatus where
  | idle
  | connecting
  | streaming
  | toolExec
  | error
deriving DecidableEq

public inductive CPhase where
  | idle
  | gathering
  | planning
  | thinking
  | executing
  | verifying
  | done
  | error
deriving DecidableEq

/-- Tool part lifecycle. -/
public inductive ToolSt where
  | pending
  | running
  | success
  | error
deriving DecidableEq

/-- Renderable parts. Ids and timestamps stay out: the suite never
    pins them. Tool args ride as key/value pairs and pass through. -/
public inductive UPart where
  | text (content : List Char) (streaming : Bool)
  | tool (callId : List Char) (name : List Char)
      (args : List (List Char × List Char)) (st : ToolSt)
      (result : Option (List Char))
  | plan (content : List Char)
  | custom (kind : List Char)
deriving DecidableEq

/-- A message: role plus parts. -/
public structure UMsg where
  assistant : Bool
  parts : List UPart
deriving DecidableEq

/-- The chat state. -/
public structure ChatSt where
  status : CStatus
  messages : List UMsg
  phase : CPhase
  error : Option (List Char)
  usageIn : Nat
  usageOut : Nat
  iterations : Nat
deriving DecidableEq

/-- The initial state. -/
public def initial : ChatSt :=
  ⟨.idle, [], .idle, none, 0, 0, 0⟩

/-- Loop events. Progress and block-content ends stay out: no test
    pins them. -/
public inductive Ev where
  | delta (text : List Char)
  | tstart (callId : List Char) (name : List Char)
      (args : List (List Char × List Char))
  | tend (callId : List Char) (success : Bool)
      (content : List Char)
  | phase (to : CPhase)
  | planEv (content : List Char)
  | doneEv
  | errEv (msg : List Char)
  | iterEnd (n : Nat) (input : Nat) (output : Nat)
deriving DecidableEq

/-- Actions: sends, resets, and errors route directly; events route
    through the resolvers first. -/
public inductive Act where
  | send (parts : List UPart)
  | resetEv
  | setErr (msg : List Char)
  | ev (e : Ev)
deriving DecidableEq

/-- Event tags for resolver matching. -/
public inductive EvTag where
  | delta
  | tstart
  | tend
  | phase
  | plan
  | done
  | errEv
  | iterEnd
deriving DecidableEq

public def tagOf : Ev → EvTag
  | .delta _ => .delta
  | .tstart _ _ _ => .tstart
  | .tend _ _ _ => .tend
  | .phase _ => .phase
  | .planEv _ => .plan
  | .doneEv => .done
  | .errEv _ => .errEv
  | .iterEnd _ _ _ => .iterEnd

/-- Replace the last element. -/
public def setLastGeneral : List α → α → List α
  | [], _ => []
  | [_], m => [m]
  | x :: xs, m => x :: setLastGeneral xs m

/-- Append a part to the assistant message, creating it when absent. -/
public def appendAssistant (p : UPart) (st : ChatSt) : ChatSt :=
  match st.messages.getLast? with
  | some m =>
    if m.assistant then
      { st with
        messages := setLastGeneral st.messages ⟨true, m.parts ++ [p]⟩ }
    else
      { st with messages := st.messages ++ [⟨true, [p]⟩] }
  | none =>
    { st with messages := [⟨true, [p]⟩] }

/-- A text delta accumulates into the streaming part. -/
public def applyDelta (t : List Char) (st : ChatSt) : ChatSt :=
  match st.messages.getLast? with
  | some m =>
    if m.assistant then
      match m.parts.getLast? with
      | some (.text content true) =>
        let parts :=
          setLastGeneral m.parts (.text (content ++ t) true)
        { st with
          status := .streaming,
          messages := setLastGeneral st.messages ⟨true, parts⟩ }
      | _ =>
        { st with
          status := .streaming,
          messages :=
            setLastGeneral st.messages
              ⟨true, m.parts ++ [.text t true]⟩ }
    else
      { st with
        status := .streaming,
        messages := st.messages ++ [⟨true, [.text t true]⟩] }
  | none =>
    { st with
      status := .streaming,
      messages := [⟨true, [.text t true]⟩] }

/-- A tool start finalizes streaming text and opens a running part. -/
public def applyTStart (cid : List Char) (name : List Char)
    (args : List (List Char × List Char)) (st : ChatSt) : ChatSt :=
  let msgs : List UMsg :=
    match st.messages.getLast? with
    | some m =>
      if m.assistant then st.messages
      else st.messages ++ [{ assistant := true, parts := [] }]
    | none => [{ assistant := true, parts := [] }]
  match msgs.getLast? with
  | some m =>
    let parts : List UPart :=
      match m.parts.getLast? with
      | some (.text content true) =>
        setLastGeneral m.parts (.text content false)
      | _ => m.parts
    let parts := parts ++ [UPart.tool cid name args .running none]
    { st with
      status := .toolExec,
      messages := setLastGeneral msgs ⟨true, parts⟩ }
  | none => st

/-- A tool end settles the matching part. -/
public def applyTEnd (cid : List Char) (ok : Bool)
    (content : List Char) (st : ChatSt) : ChatSt :=
  match st.messages.getLast? with
  | some m =>
    if m.assistant then
      let parts :=
        m.parts.map fun p =>
          match p with
          | .tool c n a _ _ =>
            if c = cid then
              .tool c n a (if ok then .success else .error)
                (some content)
            else p
          | _ => p
      { st with
        messages := setLastGeneral st.messages ⟨true, parts⟩ }
    else st
  | none => st

/-- The phase-to-status map; unlisted phases keep the status. -/
public def phaseStatus : CPhase → Option CStatus
  | .thinking => some .streaming
  | .executing => some .toolExec
  | .done => some .idle
  | .error => some .error
  | _ => none

public def applyPhase (to : CPhase) (st : ChatSt) : ChatSt :=
  { st with phase := to, status := (phaseStatus to).getD st.status }

/-- Usage accumulates; iterations take the latest. -/
public def applyIter (n : Nat) (i : Nat) (o : Nat)
    (st : ChatSt) : ChatSt :=
  { st with
    usageIn := st.usageIn + i,
    usageOut := st.usageOut + o, iterations := n }

/-- Finalize every streaming text part. -/
public def finParts : List UPart → List UPart
  | [] => []
  | .text c true :: ps => .text c false :: finParts ps
  | p :: ps => p :: finParts ps

public def applyDone (st : ChatSt) : ChatSt :=
  { st with
    status := .idle, phase := .done,
    messages :=
      st.messages.map fun m =>
        if m.assistant then ⟨true, finParts m.parts⟩ else m }

/-- The event switch. -/
public def applyEv : Ev → ChatSt → ChatSt
  | .delta t, st => applyDelta t st
  | .tstart c n a, st => applyTStart c n a st
  | .tend c ok content, st => applyTEnd c ok content st
  | .phase to, st => applyPhase to st
  | .planEv c, st => appendAssistant (.plan c) st
  | .doneEv, st => applyDone st
  | .errEv msg, st =>
    { st with status := .error, error := some msg, phase := .error }
  | .iterEnd n i o, st => applyIter n i o st

/-- The resolver loop: first matching pair wins, silence falls
    through to the switch. -/
public def applyResolvers
    : List (EvTag × UPart) → Ev → ChatSt → ChatSt
  | [], e, st => applyEv e st
  | (tag, p) :: rs, e, st =>
    if tag = tagOf e then appendAssistant p st
    else applyResolvers rs e st

/-- One action. -/
public def applyAct
    : List (EvTag × UPart) → Act → ChatSt → ChatSt
  | _, .send parts, st =>
    { st with
      status := .connecting, error := none,
      messages := st.messages ++ [⟨false, parts⟩] }
  | _, .resetEv, _ => initial
  | _, .setErr msg, st =>
    { st with status := .error, error := some msg }
  | rs, .ev e, st => applyResolvers rs e st

/-- A script of actions. -/
public def runActs
    : List (EvTag × UPart) → List Act → ChatSt → ChatSt
  | rs, acts, st => acts.foldl (fun s a => applyAct rs a s) st

/-- Last-message parts, for focused claims. -/
public def stParts (st : ChatSt) : List UPart :=
  match st.messages.getLast? with
  | some m => m.parts
  | none => []

/-- The initial state is idle and empty. -/
public theorem initial_shape :
    initial = ⟨.idle, [], .idle, none, 0, 0, 0⟩ := by
  decide

/-- A send connects and appends the user message. -/
public theorem send_connects :
    applyAct [] (.send [.text ['h', 'i'] false]) initial =
      ⟨.connecting, [⟨false, [.text ['h', 'i'] false]⟩],
        .idle, none, 0, 0, 0⟩ := by
  decide

/-- A delta with no assistant message opens one. -/
public theorem delta_creates :
    stParts (runActs [] [.ev (.delta ['H', 'e', 'l', 'l', 'o'])]
        initial) =
      [.text ['H', 'e', 'l', 'l', 'o'] true] := by
  decide

/-- Deltas accumulate into one streaming part. -/
public theorem delta_accumulates :
    stParts (runActs []
        [.ev (.delta ['H', 'e', 'l', 'l', 'o', ' ']),
          .ev (.delta ['w', 'o', 'r', 'l', 'd']),
          .ev (.delta ['!'])] initial) =
      [.text ['H', 'e', 'l', 'l', 'o', ' ', 'w', 'o', 'r', 'l',
        'd', '!'] true] := by
  decide

/-- A tool start opens a running part. -/
public theorem tstart_creates :
    stParts (runActs []
        [.ev (.tstart ['t', '1'] ['r', 'e', 'a', 'd']
          [(['p', 'a', 't', 'h'],
            ['/', 't', 'm', 'p'])])] initial) =
      [.tool ['t', '1'] ['r', 'e', 'a', 'd']
        [(['p', 'a', 't', 'h'], ['/', 't', 'm', 'p'])]
        .running none] := by
  decide

/-- A tool start finalizes the streaming text before it. -/
public theorem tstart_finalizes :
    stParts (runActs []
        [.ev (.delta ['T', 'e', 'x', 't']),
          .ev (.tstart ['t', '1'] ['r', 'e', 'a', 'd'] [])]
        initial) =
      [.text ['T', 'e', 'x', 't'] false,
        .tool ['t', '1'] ['r', 'e', 'a', 'd'] [] .running none] := by
  decide

/-- A successful end settles the part with its result. -/
public theorem tend_success :
    stParts (runActs []
        [.ev (.tstart ['t', '1'] ['r'] []),
          .ev (.tend ['t', '1'] true ['o', 'k'])] initial) =
      [.tool ['t', '1'] ['r'] [] .success (some ['o', 'k'])] := by
  decide

/-- A failed end marks the part erroneous. -/
public theorem tend_error :
    stParts (runActs []
        [.ev (.tstart ['t', '1'] ['r'] []),
          .ev (.tend ['t', '1'] false ['n', 'o'])] initial) =
      [.tool ['t', '1'] ['r'] [] .error (some ['n', 'o'])] := by
  decide

/-- Thinking streams. -/
public theorem phase_thinking :
    runActs [] [.ev (.phase .thinking)] initial =
      ⟨.streaming, [], .thinking, none, 0, 0, 0⟩ := by
  decide

/-- Executing runs tools. -/
public theorem phase_executing :
    runActs [] [.ev (.phase .executing)] initial =
      ⟨.toolExec, [], .executing, none, 0, 0, 0⟩ := by
  decide

/-- A ready plan appends a plan part. -/
public theorem plan_ready :
    stParts (runActs [] [.ev (.planEv ['p'])] initial) =
      [.plan ['p']] := by
  decide

/-- Done finalizes streaming parts and idles. -/
public theorem done_finalizes :
    runActs [] [.ev (.delta ['H', 'i']), .ev .doneEv] initial =
      ⟨.idle, [⟨true, [.text ['H', 'i'] false]⟩],
        .done, none, 0, 0, 0⟩ := by
  decide

/-- An error event fails the chat. -/
public theorem error_fails :
    runActs [] [.ev (.errEv ['b', 'a', 'd'])] initial =
      ⟨.error, [], .error, some ['b', 'a', 'd'], 0, 0, 0⟩ := by
  decide

/-- Usage sums across iterations. -/
public theorem usage_accumulates :
    runActs []
        [.ev (.iterEnd 1 100 50), .ev (.iterEnd 2 200 80)]
        initial =
      ⟨.idle, [], .idle, none, 300, 130, 2⟩ := by
  decide

/-- Reset returns to the initial state. -/
public theorem reset_restores :
    runActs []
        [.ev (.delta ['x']), .ev (.errEv ['f']), .resetEv]
        initial = initial := by
  decide

/-- A mixed script keeps every part in order. -/
public theorem multi_tool :
    stParts (runActs []
        [.ev (.delta ['A']),
          .ev (.tstart ['t', '1'] ['r'] []),
          .ev (.tend ['t', '1'] true ['c', 'A']),
          .ev (.tstart ['t', '2'] ['r'] []),
          .ev (.tend ['t', '2'] true ['c', 'B']),
          .ev (.delta ['B']),
          .ev .doneEv] initial) =
      [.text ['A'] false,
        .tool ['t', '1'] ['r'] [] .success (some ['c', 'A']),
        .tool ['t', '2'] ['r'] [] .success (some ['c', 'B']),
        .text ['B'] false] := by
  decide

/-- A matching resolver intercepts with its part. -/
public theorem resolver_intercepts :
    stParts (runActs [(.plan, .custom ['k'])]
        [.ev (.planEv ['p'])] initial) =
      [.custom ['k']] := by
  decide

/-- A resolver that misses falls through to the switch. -/
public theorem resolver_fallthrough :
    stParts (runActs [(.delta, .custom ['k'])]
        [.ev (.planEv ['p'])] initial) =
      [.plan ['p']] := by
  decide

/-- Set-error fails with its message. -/
public theorem set_error_fails :
    runActs [] [.setErr ['l', 'o', 's', 't']] initial =
      ⟨.error, [], .idle, some ['l', 'o', 's', 't'], 0, 0, 0⟩ := by
  decide

/-- Text after a tool call opens a fresh streaming part. -/
public theorem text_after_tool :
    stParts (runActs []
        [.ev (.delta ['A']),
          .ev (.tstart ['t', '1'] ['r'] []),
          .ev (.tend ['t', '1'] true ['o', 'k']),
          .ev (.delta ['B'])] initial) =
      [.text ['A'] false,
        .tool ['t', '1'] ['r'] [] .success (some ['o', 'k']),
        .text ['B'] true] := by
  decide

/-- Guarded resolver outcomes (RR-09): a resolver may skip, throw, return
    a non-custom object (async Promise, spoofed part), or return a custom
    part. Only the custom outcome intercepts; everything else falls
    through to the next resolver or the built-in switch. -/
public inductive ROutcome where
  | skip
  | boom
  | alien
  | part (p : UPart)
deriving DecidableEq

/-- The guarded resolver loop: first custom outcome wins. -/
public def applyResolversGuarded
    : List (EvTag × ROutcome) → Ev → ChatSt → ChatSt
  | [], e, st => applyEv e st
  | (_, .skip) :: rs, e, st => applyResolversGuarded rs e st
  | (_, .boom) :: rs, e, st => applyResolversGuarded rs e st
  | (_, .alien) :: rs, e, st => applyResolversGuarded rs e st
  | (tag, .part p) :: rs, e, st =>
    if tag = tagOf e then appendAssistant p st
    else applyResolversGuarded rs e st

/-- A throwing resolver is skipped; the delta still lands as text. -/
public theorem guarded_throw_skips :
    stParts (applyResolversGuarded
        [(.delta, .boom)] (.delta ['h', 'i']) initial) =
      [.text ['h', 'i'] true] := by
  decide

/-- A non-custom result (async Promise in TS) is skipped. -/
public theorem guarded_alien_skips :
    stParts (applyResolversGuarded
        [(.delta, .alien)] (.delta ['h', 'i']) initial) =
      [.text ['h', 'i'] true] := by
  decide

/-- A custom outcome intercepts and shadows the built-in delta. -/
public theorem guarded_custom_wins :
    stParts (applyResolversGuarded
        [(.delta, .part (.custom ['k']))] (.delta ['h', 'i']) initial) =
      [.custom ['k']] := by
  decide

/-- A skipped resolver passes to the next custom outcome. -/
public theorem guarded_second_wins :
    stParts (applyResolversGuarded
        [(.delta, .skip), (.delta, .part (.custom ['s']))]
        (.delta ['h', 'i']) initial) =
      [.custom ['s']] := by
  decide

/-- A throwing resolver passes to the next custom outcome. -/
public theorem guarded_boom_then_custom :
    stParts (applyResolversGuarded
        [(.delta, .boom), (.delta, .part (.custom ['s']))]
        (.delta ['h', 'i']) initial) =
      [.custom ['s']] := by
  decide

end CaliberChatReducer
