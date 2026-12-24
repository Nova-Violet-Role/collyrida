module

namespace CaliberAgentConfig

/-- Builder input: the required triple plus the two defaulted
    numbers. Temperature in thousandths (0.7 = 700). Optional
    pass-through fields (model, maxSteps, tools, skills,
    permissions) carry no logic and stay suite-tested. -/
public structure Builder where
  id : Option (List Char)
  name : Option (List Char)
  prompt : Option (List Char)
  temperature : Option Nat
  maxIterations : Option Nat

/-- Which required field is missing. -/
public inductive Missing where
  | id
  | name
  | prompt
deriving DecidableEq

/-- A built config: required triple plus resolved numbers. -/
public structure Built where
  id : List Char
  name : List Char
  prompt : List Char
  temperature : Nat
  maxIterations : Nat
deriving DecidableEq

/-- A build outcome: either a built config or the missing field. -/
public inductive BuildOut where
  | ok (b : Built)
  | error (m : Missing)
deriving DecidableEq

/-- Build: missing or empty fields fail in id/name/prompt order, numbers
    fall back to 700 and 50. Empty counts missing, mirroring the TS
    truthiness checks (RR-08). -/
public def buildConfig : Builder → BuildOut
  | ⟨none, _, _, _, _⟩ => .error .id
  | ⟨some [], _, _, _, _⟩ => .error .id
  | ⟨some _, none, _, _, _⟩ => .error .name
  | ⟨some _, some [], _, _, _⟩ => .error .name
  | ⟨some _, some _, none, _, _⟩ => .error .prompt
  | ⟨some _, some _, some [], _, _⟩ => .error .prompt
  | ⟨some id, some name, some prompt, t, m⟩ =>
    .ok ⟨id, name, prompt, t.getD 700, m.getD 50⟩

/-- A complete triple builds with defaults. -/
public theorem build_ok_defaults :
    buildConfig ⟨some ['a', '1'], some ['A'], some ['P'],
        none, none⟩ =
      .ok ⟨['a', '1'], ['A'], ['P'], 700, 50⟩ := by
  decide

/-- Explicit numbers override the defaults. -/
public theorem build_overrides :
    buildConfig ⟨some ['a', '1'], some ['A'], some ['P'],
        some 300, some 100⟩ =
      .ok ⟨['a', '1'], ['A'], ['P'], 300, 100⟩ := by
  decide

/-- A missing id fails as id. -/
public theorem build_missing_id :
    buildConfig ⟨none, some ['A'], some ['P'], none, none⟩ =
      .error Missing.id := by
  decide

/-- A missing name fails as name. -/
public theorem build_missing_name :
    buildConfig ⟨some ['a', '1'], none, some ['P'],
        none, none⟩ = .error Missing.name := by
  decide

/-- A missing prompt fails as prompt. -/
public theorem build_missing_prompt :
    buildConfig ⟨some ['a', '1'], some ['A'], none,
        none, none⟩ = .error Missing.prompt := by
  decide

/-- The id check runs before the name check. -/
public theorem build_id_first :
    buildConfig ⟨none, none, some ['P'], none, none⟩ =
      .error Missing.id := by
  decide

/-- An empty id fails as id (RR-08). -/
public theorem build_empty_id :
    buildConfig ⟨some [], some ['A'], some ['P'], none, none⟩ =
      .error Missing.id := by
  decide

/-- An empty name fails as name. -/
public theorem build_empty_name :
    buildConfig ⟨some ['a'], some [], some ['P'], none, none⟩ =
      .error Missing.name := by
  decide

/-- An empty prompt fails as prompt. -/
public theorem build_empty_prompt :
    buildConfig ⟨some ['a'], some ['A'], some [], none, none⟩ =
      .error Missing.prompt := by
  decide

/-- Zero numbers are kept, not defaulted. -/
public theorem build_zero_kept :
    buildConfig ⟨some ['a'], some ['A'], some ['P'], some 0, some 0⟩ =
      .ok ⟨['a'], ['A'], ['P'], 0, 0⟩ := by
  decide

/-- Whitespace-only fields build: truthiness, not trimming. -/
public theorem build_whitespace_ok :
    buildConfig ⟨some [' '], some [' '], some [' '], none, none⟩ =
      .ok ⟨[' '], [' '], [' '], 700, 50⟩ := by
  decide

/-- Who settles a subagent spawn first (RR-16): completion at its
    tick, timeout at its tick; a tie goes to the timeout. -/
public inductive Winner where
  | completeW
  | timeoutW
deriving DecidableEq

/-- Earlier tick wins; ties resolve to the timeout. -/
public def raceWinner (tComplete tTimeout : Nat) : Winner :=
  if tComplete < tTimeout then .completeW else .timeoutW

/-- Completion strictly first wins. -/
public theorem race_complete_first :
    raceWinner 5 50 = .completeW := by
  decide

/-- Timeout strictly first wins. -/
public theorem race_timeout_first :
    raceWinner 50 5 = .timeoutW := by
  decide

/-- A tie goes to the timeout. -/
public theorem race_tie_timeout :
    raceWinner 10 10 = .timeoutW := by
  decide

end CaliberAgentConfig
