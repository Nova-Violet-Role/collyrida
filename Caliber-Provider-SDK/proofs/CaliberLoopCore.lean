module

namespace CaliberLoopCore

/-- Abstract error slot: none, the cancellation marker, or other. -/
public inductive ErrOpt where
  | noneE
  | cancelledE
  | otherE
deriving DecidableEq

/-- The five loop outcomes. -/
public inductive Finish where
  | fComplete
  | fCancelled
  | fError
  | fBlocked
  | fMaxIter
deriving DecidableEq

/-- Finish priority: cancelled, error phase, blocked, cap, else done. -/
public def finishOf : ErrOpt → Bool → Bool → Nat → Nat → Finish
  | err, isErr, blocked, iter, max =>
    if err = .cancelledE then .fCancelled
    else if isErr then .fError
    else if blocked then .fBlocked
    else if max ≤ iter then .fMaxIter
    else .fComplete

public theorem finish_cancelled (ie b : Bool) (i m : Nat) :
    finishOf .cancelledE ie b i m = .fCancelled := by
  rfl

public theorem finish_error (err : ErrOpt) (b : Bool) (i m : Nat)
    (hne : err ≠ .cancelledE) (he : Bool) (hh : he = true) :
    finishOf err he b i m = .fError := by
  simp [finishOf, hne, hh]

public theorem finish_blocked (err : ErrOpt) (i m : Nat)
    (hne : err ≠ .cancelledE) (he : Bool) (hhe : he = false)
    (b : Bool) (hb : b = true) :
    finishOf err he b i m = .fBlocked := by
  simp [finishOf, hne, hhe, hb]

public theorem finish_maxIter (err : ErrOpt)
    (hne : err ≠ .cancelledE) (he : Bool) (hhe : he = false)
    (b : Bool) (hb : b = false) (i m : Nat) (hle : m ≤ i) :
    finishOf err he b i m = .fMaxIter := by
  simp [finishOf, hne, hhe, hb, hle]

public theorem finish_complete (err : ErrOpt)
    (hne : err ≠ .cancelledE) (he : Bool) (hhe : he = false)
    (b : Bool) (hb : b = false) (i m : Nat) (hlt : i < m) :
    finishOf err he b i m = .fComplete := by
  have hle : ¬(m ≤ i) := by omega
  simp [finishOf, hne, hhe, hb, hle]

/-- Abstract message parts and messages. -/
public inductive CPart where
  | txt : List Char → CPart
  | nonTxt : CPart

public inductive CMsg where
  | assistant : List CPart → CMsg
  | other : CMsg

public def partsOf : CMsg → Option (List CPart)
  | .assistant ps => some ps
  | .other => none

/-- The last assistant message wins. -/
public def lastAsst : List CMsg → Option (List CPart)
  | [] => none
  | m :: rest =>
    match lastAsst rest with
    | some ps => some ps
    | none => partsOf m

public def textOf : List CPart → List Char
  | [] => []
  | .txt s :: rest => s ++ textOf rest
  | .nonTxt :: rest => textOf rest

public def lastText (ms : List CMsg) : List Char :=
  match lastAsst ms with
  | some ps => textOf ps
  | none => []

public theorem lastAsst_nil : lastAsst [] = none := by
  rfl

public theorem lastAsst_other (rest : List CMsg) :
    lastAsst (.other :: rest) = lastAsst rest := by
  simp only [lastAsst]
  cases h : lastAsst rest <;> simp [partsOf]

public theorem lastAsst_later (qs : List CPart) (rest : List CMsg)
    (ps : List CPart) (h : lastAsst rest = some ps) :
    lastAsst (.assistant qs :: rest) = some ps := by
  simp only [lastAsst, h]

public theorem lastAsst_first (qs : List CPart) (rest : List CMsg)
    (h : lastAsst rest = none) :
    lastAsst (.assistant qs :: rest) = some qs := by
  simp only [lastAsst, h, partsOf]

public theorem textOf_nil : textOf [] = [] := by
  rfl

public theorem textOf_txt (s : List Char) (rest : List CPart) :
    textOf (.txt s :: rest) = s ++ textOf rest := by
  rfl

public theorem textOf_nonTxt (rest : List CPart) :
    textOf (.nonTxt :: rest) = textOf rest := by
  rfl

public theorem lastText_nil : lastText [] = [] := by
  rfl

/-- Bridge filter: exclusion wins, then inclusion, else admit. -/
public def allowed : Bool → Option Bool → Bool
  | exclHit, none => !exclHit
  | exclHit, some inclHit => !exclHit && inclHit

public theorem allowed_excluded (o : Option Bool) :
    allowed true o = false := by
  cases o <;> rfl

public theorem allowed_no_filter : allowed false none = true := by
  rfl

public theorem allowed_incl_hit : allowed false (some true) = true := by
  rfl

public theorem allowed_incl_miss : allowed false (some false) = false := by
  rfl

/-- Bridge names prefix the client id. -/
public def prefixed (p n : List Char) : List Char := p ++ n

public theorem prefixed_length (p n : List Char) :
    (prefixed p n).length = p.length + n.length := by
  simp [prefixed, List.length_append]

public theorem prefixed_nil (p : List Char) : prefixed p [] = p := by
  simp [prefixed]

/-- Sweep domains: 3 errors × 2 × 2 × 4 × 4 = 192 cases. -/
public def sweepErrs : List ErrOpt := [.noneE, .cancelledE, .otherE]

public def sweepBools : List Bool := [true, false]

public def sweepNats : List Nat := [0, 1, 2, 3]

/-- The sweep: each outcome matches its characterization. -/
public def sweepOk : Bool :=
  sweepErrs.all fun e =>
    sweepBools.all fun ie =>
      sweepBools.all fun b =>
        sweepNats.all fun i =>
          sweepNats.all fun m =>
            decide (finishOf e ie b i m = .fCancelled) ==
                decide (e = .cancelledE) &&
            decide (finishOf e ie b i m = .fError) ==
              (decide (e ≠ .cancelledE) && ie) &&
            decide (finishOf e ie b i m = .fBlocked) ==
              (decide (e ≠ .cancelledE) && !ie && b) &&
            decide (finishOf e ie b i m = .fMaxIter) ==
              (decide (e ≠ .cancelledE) && !ie && !b &&
                decide (m ≤ i)) &&
            decide (finishOf e ie b i m = .fComplete) ==
              (decide (e ≠ .cancelledE) && !ie && !b &&
                decide (i < m))

#eval sweepErrs.length * sweepBools.length * sweepBools.length *
  sweepNats.length * sweepNats.length
#eval sweepOk

public theorem sweep_holds : sweepOk = true := by
  decide

/-- Deep copy of parts at intake (RR-14): the clone carries the same
    values, so extraction over the clone equals extraction over the
    original. In TS the copy severs object identity; in this value
    model identity is the equality itself. -/
public def cloneParts : List CPart → List CPart
  | [] => []
  | p :: ps => p :: cloneParts ps

/-- Deep copy of messages at intake. -/
public def cloneMsgs : List CMsg → List CMsg
  | [] => []
  | .assistant ps :: rest => .assistant (cloneParts ps) :: cloneMsgs rest
  | .other :: rest => .other :: cloneMsgs rest

/-- Cloning preserves extracted text. -/
public theorem clone_textOf (ps : List CPart) :
    textOf (cloneParts ps) = textOf ps := by
  induction ps with
  | nil => rfl
  | cons p ps ih =>
    cases p <;> simp [cloneParts, textOf, ih]

/-- Cloning commutes with last-assistant lookup. -/
public theorem clone_lastAsst (ms : List CMsg) :
    lastAsst (cloneMsgs ms) = (lastAsst ms).map cloneParts := by
  induction ms with
  | nil => rfl
  | cons m rest ih =>
    cases h1 : lastAsst rest with
    | some ps =>
      cases m <;> simp [cloneMsgs, lastAsst, h1, ih]
    | none =>
      cases m <;> simp [cloneMsgs, lastAsst, h1, ih, partsOf]

/-- Cloning preserves the final extracted text. -/
public theorem clone_lastText (ms : List CMsg) :
    lastText (cloneMsgs ms) = lastText ms := by
  unfold lastText
  rw [clone_lastAsst]
  cases lastAsst ms with
  | none => rfl
  | some ps => simp [clone_textOf]

end CaliberLoopCore
