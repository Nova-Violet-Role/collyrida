module

namespace CaliberPermissions

/-- Fuel-bounded glob match: structural on the fuel, so the kernel
    reduces it (well-founded `termination_by` recursion does not
    reduce under `decide`). `*` takes any run including empty, `?`
    takes exactly one character, anything else matches literally. -/
public def globMatchFuel : Nat → List Char → List Char → Bool
  | 0, _, _ => false
  | _ + 1, [], [] => true
  | _ + 1, [], _ :: _ => false
  | f + 1, '*' :: ps, [] => globMatchFuel f ps []
  | f + 1, '*' :: ps, v :: vs =>
    globMatchFuel f ps (v :: vs) || globMatchFuel f ('*' :: ps) vs
  | _ + 1, '?' :: _ps, [] => false
  | f + 1, '?' :: ps, _ :: vs => globMatchFuel f ps vs
  | _ + 1, _ :: _, [] => false
  | f + 1, p :: ps, v :: vs =>
    (p == v) && globMatchFuel f ps vs

/-- Glob match with fixed generous fuel. Positive theorems prove
    the fuel adequate: a starved positive would compute false and
    go red, and the suite cross-checks every shape through the
    real regex engine, which has no fuel. -/
public def globMatch : List Char → List Char → Bool :=
  globMatchFuel 1000

/-- Permission decisions. -/
public inductive Decision where
  | allow
  | deny
  | ask
deriving DecidableEq

/-- A permission rule: glob patterns plus a decision. -/
public structure PRule where
  tool : List Char
  action : List Char
  decision : Decision

/-- First matching rule wins; silence means ask. -/
public def matchPerm
    : List PRule → List Char → List Char → Decision
  | [], _, _ => .ask
  | r :: rs, t, a =>
    if globMatch r.tool t && globMatch r.action a then r.decision
    else matchPerm rs t a

/-- An exact pattern hits its value. -/
public theorem glob_exact_hit :
    globMatch ['r', 'e', 'a', 'd'] ['r', 'e', 'a', 'd'] = true := by
  decide

/-- An exact pattern misses anything else. -/
public theorem glob_exact_miss :
    globMatch ['r', 'e', 'a', 'd'] ['w', 'r', 'i', 't', 'e'] =
      false := by
  decide

/-- A trailing star takes a non-empty tail. -/
public theorem glob_star_suffix_hit :
    globMatch ['e', 'x', 'e', 'c', 'u', 't', 'e', '_', '*']
      ['e', 'x', 'e', 'c', 'u', 't', 'e', '_', 's', 'c', 'r',
        'i', 'p', 't'] = true := by
  decide

/-- A trailing star takes an empty tail. -/
public theorem glob_star_suffix_empty :
    globMatch ['e', 'x', 'e', 'c', 'u', 't', 'e', '_', '*']
      ['e', 'x', 'e', 'c', 'u', 't', 'e', '_'] = true := by
  decide

/-- A trailing star still needs its head. -/
public theorem glob_star_suffix_miss :
    globMatch ['e', 'x', 'e', 'c', 'u', 't', 'e', '_', '*']
      ['r', 'e', 'a', 'd'] = false := by
  decide

/-- A question mark takes one character. -/
public theorem glob_q_hit :
    globMatch ['r', 'e', 'a', '?'] ['r', 'e', 'a', 'd'] =
      true := by
  decide

/-- A question mark takes nothing on an empty tail. -/
public theorem glob_q_short_miss :
    globMatch ['r', 'e', 'a', '?'] ['r', 'e', 'a'] = false := by
  decide

/-- A question mark takes nothing past one character. -/
public theorem glob_q_long_miss :
    globMatch ['r', 'e', 'a', '?'] ['r', 'e', 'a', 'd', 's'] =
      false := by
  decide

/-- A lone star matches anything. -/
public theorem glob_star_all :
    globMatch ['*'] ['a', 'n', 'y', 't', 'h', 'i', 'n', 'g'] =
      true := by
  decide

/-- A lone star matches empty. -/
public theorem glob_star_empty :
    globMatch ['*'] [] = true := by
  decide

/-- A dot matches literally. -/
public theorem glob_dot_literal :
    globMatch ['f', 'i', 'l', 'e', '.', 't', 'x', 't']
      ['f', 'i', 'l', 'e', '.', 't', 'x', 't'] = true := by
  decide

/-- A dot is not a wildcard. -/
public theorem glob_dot_not_wild :
    globMatch ['f', 'i', 'l', 'e', '.', 't', 'x', 't']
      ['f', 'i', 'l', 'e', 'x', 't', 'x', 't'] = false := by
  decide

/-- No rules means ask. -/
public theorem perm_default_ask :
    matchPerm ([] : List PRule) ['r', 'e', 'a', 'd']
      ['e', 'x', 'e', 'c', 'u', 't', 'e'] = .ask := by
  decide

/-- The first matching rule wins. -/
public theorem perm_first_wins :
    matchPerm [⟨['r', 'e', 'a', 'd'], ['*'], .deny⟩,
        ⟨['*'], ['*'], .allow⟩]
      ['r', 'e', 'a', 'd'] ['e', 'x', 'e', 'c', 'u', 't', 'e'] =
      .deny := by
  decide

/-- A miss falls through to the wildcard. -/
public theorem perm_fallthrough :
    matchPerm [⟨['r', 'e', 'a', 'd'], ['*'], .deny⟩,
        ⟨['*'], ['*'], .allow⟩]
      ['w', 'r', 'i', 't', 'e'] ['e', 'x', 'e', 'c', 'u', 't', 'e'] =
      .allow := by
  decide

/-- No matching rule means ask. -/
public theorem perm_nomatch_ask :
    matchPerm [⟨['r', 'e', 'a', 'd'],
        ['d', 'e', 'l', 'e', 't', 'e'], .deny⟩]
      ['w', 'r', 'i', 't', 'e'] ['e', 'x', 'e', 'c', 'u', 't', 'e'] =
      .ask := by
  decide

/-- An action pattern denies its matches. -/
public theorem perm_action_deny :
    matchPerm [⟨['*'],
        ['d', 'e', 'l', 'e', 't', 'e', '*'], .deny⟩]
      ['f', 'i', 'l', 'e']
      ['d', 'e', 'l', 'e', 't', 'e', '_', 'a', 'l', 'l'] =
      .deny := by
  decide

/-- An action pattern spares its misses. -/
public theorem perm_action_miss_ask :
    matchPerm [⟨['*'],
        ['d', 'e', 'l', 'e', 't', 'e', '*'], .deny⟩]
      ['f', 'i', 'l', 'e'] ['r', 'e', 'a', 'd'] = .ask := by
  decide

/-- Star-free patterns hold no wildcards. -/
public def starFree (p : List Char) : Bool :=
  !p.contains '*' && !p.contains '?'

/-- Star-free heads are literal and leave a star-free tail. -/
public theorem starFree_cons (c : Char) (cs : List Char) :
    starFree (c :: cs) = true →
    c ≠ '*' ∧ c ≠ '?' ∧ starFree cs = true := by
  intro h
  have hstar : c ≠ '*' := by
    intro hcon
    subst hcon
    simp [starFree] at h
  have hq : c ≠ '?' := by
    intro hcon
    subst hcon
    simp [starFree] at h
  have e1 : ('*' == c) = false := by
    cases hc : (('*' == c)) with
    | false => rfl
    | true =>
      have hcd2 : '*' = c := by rw [← beq_iff_eq]; exact hc
      exact absurd hcd2.symm hstar
  have e2 : ('?' == c) = false := by
    cases hc : (('?' == c)) with
    | false => rfl
    | true =>
      have hcd2 : '?' = c := by rw [← beq_iff_eq]; exact hc
      exact absurd hcd2.symm hq
  refine ⟨hstar, hq, ?_⟩
  simp only [starFree, List.contains_cons, e1, e2,
    Bool.false_or] at h ⊢
  exact h

/-- Star-free patterns match exactly their equal: all metacharacters
    are literal. Needs one fuel per character plus one. -/
public theorem glob_starfree_eq (fuel : Nat) :
    ∀ (p v : List Char),
    fuel ≥ p.length + v.length + 1 →
    starFree p = true →
    globMatchFuel fuel p v = decide (p = v) := by
  induction fuel with
  | zero =>
    intro _ _ hlen _
    omega
  | succ f ih =>
    intro p v hlen hsf
    cases p with
    | nil =>
      cases v with
      | nil =>
        simp [globMatchFuel]
      | cons v vs =>
        simp [globMatchFuel]
    | cons c cs =>
      cases v with
      | nil =>
        obtain ⟨hstar, hq, -⟩ := starFree_cons c cs hsf
        simp [globMatchFuel, hstar, hq]
      | cons d ds =>
        obtain ⟨hstar, hq, hsf2⟩ := starFree_cons c cs hsf
        have hlen2 : f ≥ cs.length + ds.length + 1 := by
          simp only [List.length_cons] at hlen
          omega
        have hrec := ih cs ds hlen2 hsf2
        have harm : globMatchFuel (f + 1) (c :: cs) (d :: ds) =
            ((c == d) && globMatchFuel f cs ds) := by
          simp [globMatchFuel, hstar, hq]
        rw [harm, hrec]
        by_cases hcd : c = d
        case pos =>
          subst hcd
          have hbeq : (c == c) = true := by simp
          have hcons :
              decide (c :: cs = c :: ds) =
                decide (cs = ds) := by
            have hiff : (c :: cs = c :: ds) ↔
                (cs = ds) := by
              constructor
              · intro hcon
                cases hcon
                rfl
              · intro hcon
                rw [hcon]
            simp [hiff]
          simp [hbeq, hcons]
        case neg =>
          have hbeq : (c == d) = false := by
            cases hc : (c == d) with
            | false => rfl
            | true =>
              have hcd2 : c = d := by
                rw [← beq_iff_eq]
                exact hc
              exact absurd hcd2 hcd
          have hne : (c :: cs) ≠ (d :: ds) := by
            intro hcon
            injection hcon with hcd2 _
            exact hcd hcd2
          have hdec : decide (c :: cs = d :: ds) =
              false := by
            simp [hne]
          simp only [hbeq, hdec, Bool.false_and]

/-- Silence means ask. -/
public theorem matchPerm_nil (t a : List Char) :
    matchPerm [] t a = .ask := by
  rfl

/-- A matching head decides at once. -/
public theorem matchPerm_cons_match
    (r : PRule) (rs : List PRule) (t a : List Char) :
    (globMatch r.tool t && globMatch r.action a) = true →
    matchPerm (r :: rs) t a = r.decision := by
  intro h
  unfold matchPerm
  simp [h]

/-- A missing head is transparent. -/
public theorem matchPerm_cons_nomatch
    (r : PRule) (rs : List PRule) (t a : List Char) :
    (globMatch r.tool t && globMatch r.action a) = false →
    matchPerm (r :: rs) t a = matchPerm rs t a := by
  intro h
  simp [matchPerm, h]

/-- Every verdict traces to ask-by-default or to the rule that spoke. -/
public theorem matchPerm_sound
    (rules : List PRule) (t a : List Char) (d : Decision) :
    matchPerm rules t a = d →
    d = .ask ∨
      ∃ r ∈ rules,
        r.decision = d ∧
          (globMatch r.tool t && globMatch r.action a) =
            true := by
  induction rules with
  | nil =>
    intro h
    unfold matchPerm at h
    exact Or.inl h.symm
  | cons r rs ih =>
    intro h
    unfold matchPerm at h
    cases hb : (globMatch r.tool t && globMatch r.action a)
    · simp [hb] at h
      rcases ih h with rfl | ⟨r', hm, hd, hmt⟩
      · exact Or.inl rfl
      · refine Or.inr ⟨r', ?_, hd, hmt⟩
        simp only [List.mem_cons]
        apply Or.inr
        exact hm
    · simp [hb] at h
      refine Or.inr ⟨r, ?_, h, hb⟩
      simp only [List.mem_cons]
      apply Or.inl
      trivial

/-- The naive spec: filter to matches, take the head. -/
public def matchPermNaive
    (rules : List PRule) (t a : List Char) : Decision :=
  match rules.filter
      (fun r => globMatch r.tool t && globMatch r.action a) with
  | [] => .ask
  | r :: _ => r.decision

/-- The naive spec unrolls one step like the loop. -/
public theorem matchPermNaive_cons
    (r : PRule) (rs : List PRule) (t a : List Char) :
    matchPermNaive (r :: rs) t a =
      if (globMatch r.tool t && globMatch r.action a) then
        r.decision
      else matchPermNaive rs t a := by
  simp only [matchPermNaive, List.filter_cons]
  cases hb : (globMatch r.tool t && globMatch r.action a) <;>
    simp [hb]

/-- The loop equals the naive spec on every input. -/
public theorem matchPerm_eq_naive
    (rules : List PRule) (t a : List Char) :
    matchPerm rules t a = matchPermNaive rules t a := by
  induction rules with
  | nil =>
    rfl
  | cons r rs ih =>
    rw [matchPermNaive_cons]
    unfold matchPerm
    cases hb : (globMatch r.tool t && globMatch r.action a) <;>
      simp [hb, ih]

/-- Adequate fuel for the fueled matcher: along any recursion path each
    step shrinks pattern×(value+1), so `bound + 1` fuel always suffices.
    The shipped TS matcher is the two-pointer scan (no fuel); this bound
    is what the §18 fuel-1000 model lacked for long values (RR-07). -/
public def globFuelBound (p v : List Char) : Nat :=
  p.length * (v.length + 1) + 1

public theorem globFuel_stable (f : Nat) (p v : List Char)
    (h : globFuelBound p v < f) :
    globMatchFuel f p v = globMatchFuel (f - 1) p v := by
  induction f generalizing p v with
  | zero => exact absurd h (Nat.not_lt_zero _)
  | succ n ih =>
    cases p with
    | nil =>
      cases v with
      | nil =>
        cases n with
        | zero => simp [globFuelBound] at h
        | succ m => rfl
      | cons b vs =>
        cases n with
        | zero => rfl
        | succ m => rfl
    | cons a ps =>
      by_cases haStar : a = '*'
      · subst haStar
        cases v with
        | nil =>
          cases n with
          | zero => rfl
          | succ m =>
            have h1 : globFuelBound ps [] < m + 1 := by
              simp [globFuelBound] at h ⊢
              omega
            simp only [Nat.add_sub_cancel, globMatchFuel]
            rw [ih ps [] h1, show m + 1 - 1 = m from rfl]
        | cons b vs =>
          cases n with
          | zero => rfl
          | succ m =>
            have e1 : (ps.length + 1) * (vs.length + 1 + 1) =
                ps.length * (vs.length + 1 + 1) + (vs.length + 1 + 1) := by
              rw [Nat.add_mul, Nat.one_mul]
            have e2 : (ps.length + 1) * (vs.length + 1 + 1) =
                (ps.length + 1) * (vs.length + 1) + (ps.length + 1) := by
              rw [show vs.length + 1 + 1 = (vs.length + 1) + 1 from rfl, Nat.mul_succ]
            have h1 : globFuelBound ps (b :: vs) < m + 1 := by
              simp only [globFuelBound, List.length_cons] at h ⊢
              omega
            have h2 : globFuelBound ('*' :: ps) vs < m + 1 := by
              simp only [globFuelBound, List.length_cons] at h ⊢
              omega
            simp only [Nat.add_sub_cancel, globMatchFuel]
            rw [ih ps (b :: vs) h1, ih ('*' :: ps) vs h2, show m + 1 - 1 = m from rfl]
      · by_cases haQ : a = '?'
        · subst haQ
          cases v with
          | nil =>
            cases n with
            | zero => rfl
            | succ m => rfl
          | cons b vs =>
            cases n with
            | zero => rfl
            | succ m =>
              have h1 : globFuelBound ps vs < m + 1 := by
                have e1 : ps.length * (vs.length + 1 + 1) =
                    ps.length * (vs.length + 1) + ps.length := by
                  rw [show vs.length + 1 + 1 = (vs.length + 1) + 1 from rfl, Nat.mul_succ]
                have e2 : (ps.length + 1) * (vs.length + 1 + 1) =
                    ps.length * (vs.length + 1 + 1) + (vs.length + 1 + 1) := by
                  rw [Nat.add_mul, Nat.one_mul]
                simp only [globFuelBound, List.length_cons] at h ⊢
                omega
              simp only [Nat.add_sub_cancel, globMatchFuel]
              rw [ih ps vs h1, show m + 1 - 1 = m from rfl]
        · cases v with
          | nil =>
            cases n with
            | zero => simp [globMatchFuel, haStar, haQ]
            | succ m => simp [globMatchFuel, haStar, haQ]
          | cons b vs =>
            cases n with
            | zero => simp [globMatchFuel, haStar, haQ]
            | succ m =>
              have h1 : globFuelBound ps vs < m + 1 := by
                have e1 : ps.length * (vs.length + 1 + 1) =
                    ps.length * (vs.length + 1) + ps.length := by
                  rw [show vs.length + 1 + 1 = (vs.length + 1) + 1 from rfl, Nat.mul_succ]
                have e2 : (ps.length + 1) * (vs.length + 1 + 1) =
                    ps.length * (vs.length + 1 + 1) + (vs.length + 1 + 1) := by
                  rw [Nat.add_mul, Nat.one_mul]
                simp only [globFuelBound, List.length_cons] at h ⊢
                omega
              simp only [Nat.add_sub_cancel, globMatchFuel]
              rw [ih ps vs h1, show m + 1 - 1 = m from rfl]

/-- Any fuel at or above the bound computes the same matching answer. -/
public theorem globFuel_adequate (f : Nat) (p v : List Char)
    (h : globFuelBound p v ≤ f) :
    globMatchFuel f p v = globMatchFuel (globFuelBound p v) p v := by
  induction f generalizing p v with
  | zero =>
    have : globFuelBound p v = 0 := by omega
    simp [globFuelBound] at this
  | succ n ih =>
    by_cases hn : n < globFuelBound p v
    · have heq : n + 1 = globFuelBound p v := by omega
      rw [heq]
    · have hlt : globFuelBound p v < n + 1 := by omega
      rw [globFuel_stable (n + 1) p v hlt]
      have hle : globFuelBound p v ≤ n := by omega
      have hsub : n + 1 - 1 = n := rfl
      rw [hsub]
      exact ih p v hle

set_option maxRecDepth 10000

/-- The fixed fuel-1000 model starves on a value longer than its bound:
    `*b` against 1500 a's then b computes false at fuel 1000 while the
    shipped two-pointer matcher answers true (RR-07 witness). -/
public theorem globMatch_starves_long :
    globMatch ['*', 'b'] (List.replicate 1500 'a' ++ ['b']) = false := by
  decide

end CaliberPermissions
