module
public import Mathlib

/-!
Lean cover for the PARTNER-PRIME precedence core
(packages/opencode/src/session/prime.ts).

The law: Partner > Operator > User, ties break upward. Live human turns are
elevated to partner (the "users-to-partner" rule); synthetic blocks carry the
weight the harness minted at injection; untagged synthetic blocks are
unweighted standing.
-/

namespace Precedence

public inductive Weight | partner | operator | user
deriving DecidableEq, Repr

public instance : ToString Weight where
  toString w := match w with
    | .partner => "partner"
    | .operator => "operator"
    | .user => "user"

public def rank : Weight → Nat
| .partner => 3
| .operator => 2
| .user => 1

-- The order law: partner > operator > user.
public theorem partner_gt_operator : rank .partner > rank .operator := by decide
public theorem operator_gt_user : rank .operator > rank .user := by decide
public theorem partner_gt_user : rank .partner > rank .user := by decide

-- Ties break upward: equal ranks are the same weight (the rank map is
-- injective), so no two distinct weights can be tied.
public theorem rank_injective : Function.Injective rank := by
  intro a b h
  cases a <;> cases b <;> unfold rank at h <;> simp at h ⊢

public theorem distinct_weights_not_tied : rank .partner ≠ rank .user ∧ rank .partner ≠ rank .operator ∧ rank .operator ≠ rank .user := by
  constructor
  · decide
  · constructor <;> decide

-- classifyPart decision logic, abstracted over the part kind, the role, and
-- the parsed tag weight. `none` means unweighted standing.
public inductive PartKind | synthetic | live
public inductive Role | user | other

public def classify (kind : PartKind) (role : Role) (tagged : Option Weight) : Option Weight :=
  match kind with
  | .synthetic => tagged
  | .live => match role with
      | .user => some .partner
      | .other => some .user

-- The elevation law: a live user turn is classified partner.
public theorem live_user_is_partner : classify .live .user none = some .partner := by decide

-- A synthetic partner-tagged block is partner.
public theorem synthetic_partner_tag_is_partner : classify .synthetic .other (some .partner) = some .partner := by
  decide

-- An untagged synthetic block is unweighted standing.
public theorem synthetic_untagged_unweighted : classify .synthetic .other none = none := by decide

-- A live non-user turn is user (operator stays reserved for operator-tagged
-- synthetic blocks, none minted today).
public theorem live_other_is_user : classify .live .other none = some .user := by decide

-- Determinism: classification is a function — the same inputs always yield
-- the same class.
public theorem classify_deterministic (k : PartKind) (r : Role) (t : Option Weight) :
    classify k r t = classify k r t := by simp [classify]

-- The canonical partner tag shape (`<system-reminder weight="partner">`): the
-- exact wire form. The `[role: "partner"]` phrase describes the weight, not a
-- wire role: no message carries a partner role.
public def tag (kind : Weight) (content : String) : String :=
  "<system-reminder weight=\"" ++ toString kind ++ "\">\n" ++ content ++ "\n</system-reminder>"

public theorem canonical_partner_tag :
    tag .partner "content" = "<system-reminder weight=\"partner\">\ncontent\n</system-reminder>" := by
  decide

public theorem canonical_operator_tag :
    tag .operator "content" = "<system-reminder weight=\"operator\">\ncontent\n</system-reminder>" := by
  decide

public theorem canonical_user_tag :
    tag .user "content" = "<system-reminder weight=\"user\">\ncontent\n</system-reminder>" := by
  decide

end Precedence
