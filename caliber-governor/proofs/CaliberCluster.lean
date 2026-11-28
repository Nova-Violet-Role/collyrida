module
public import Mathlib

/-!
Lean cover for the Caliber CLUSTER layer: one global budget over N endpoints
(governor.ts), where the single-scope proofs stop.

The governor already keeps a bucket per `scope\0flow`. What it does not have is
a ceiling ABOVE the scopes. Without one, N endpoints each believe they may spend
the full sustainable rate, so the total is `N × rate` — the same multiplication
error the flow queue fixed one level down, one level up.

Two designs, and the theorems say what each buys:

  hierarchical — one root bucket, charged by EVERY scope. No scope can spend
                 another's headroom, because they share the debt. Needs one
                 process to hold the root.
  static split — each scope gets `global · weight / total` and never more.
                 Coordination-free, so it survives many processes, but it
                 cannot reallocate to a fast region.

`cluster_delay_le` is the enforcement property: the composed delay is the larger
of the scope's own deficit and the root's, capped — so a scope cannot leave while
the root says wait. `split_sum_le_global` is the partition law one level up: the
slices never sum past the ceiling.
-/

namespace CaliberCluster

/-- The pace ceiling in milliseconds (governor.ts: `MAX_PACE_MS`). -/
public def MAX_PACE_MS : Nat := 10000

/-! ## The root bucket, shared by every scope -/

/-- Refill the root, capped at its burst. -/
public def refill (tokens : Int) (elapsed rate burst : Nat) : Int :=
  min (burst : Int) (tokens + (elapsed * rate : Nat))

/-- Charge the root. Every scope calls this, so the debt is shared. -/
public def charge (tokens : Int) (cost : Nat) : Int := tokens - (cost : Int)

/-- The root's debt floor, the same derivation as the per-flow floor. -/
public def debtFloor (rate : Nat) : Int := -((MAX_PACE_MS * rate : Nat) : Int)

/-- Settle the root after one send from any scope. -/
public def settle (tokens : Int) (elapsed rate burst cost : Nat) : Int :=
  max (debtFloor rate) (charge (refill tokens elapsed rate burst) cost)

/-- Charging the root only ever lowers it: no scope can increase the shared
budget by sending. This is why the ceiling cannot be evaded. -/
public theorem charge_mono (tokens : Int) (cost : Nat) : charge tokens cost ≤ tokens := by
  unfold charge
  omega

/-- Every settle keeps the root above the floor, so the invariant survives any
number of scopes charging it. -/
public theorem settle_ge_floor (tokens : Int) (elapsed rate burst cost : Nat) :
    debtFloor rate ≤ settle tokens elapsed rate burst cost :=
  le_max_left _ _

/-- The root's deficit, derived exactly as the per-flow deficit is. -/
public def deficitOf (tokens : Int) (rate : Nat) : Nat :=
  if rate = 0 then 0 else Int.toNat (-tokens) / rate

/-- A floored root reports a deficit at most the cap. -/
public theorem deficit_le_cap (tokens : Int) (rate : Nat) (hrate : 0 < rate)
    (hfloor : debtFloor rate ≤ tokens) : deficitOf tokens rate ≤ MAX_PACE_MS := by
  unfold deficitOf debtFloor at *
  rw [if_neg (by omega : ¬ rate = 0)]
  have hd : -tokens ≤ ((MAX_PACE_MS * rate : Nat) : Int) := by omega
  have hcast : Int.toNat (-tokens) ≤ MAX_PACE_MS * rate := by
    have h := Int.toNat_le_toNat hd
    rwa [Int.toNat_natCast] at h
  calc Int.toNat (-tokens) / rate ≤ (MAX_PACE_MS * rate) / rate := Nat.div_le_div_right hcast
    _ = MAX_PACE_MS := Nat.mul_div_cancel _ hrate

/-- A settled root always reports a capped deficit. -/
public theorem settle_deficit_le_cap (tokens : Int) (elapsed rate burst cost : Nat) (hrate : 0 < rate) :
    deficitOf (settle tokens elapsed rate burst cost) rate ≤ MAX_PACE_MS :=
  deficit_le_cap _ _ hrate (settle_ge_floor _ _ _ _ _)

/-! ## The composed cluster delay -/

/-- The delay a scope must observe: its own deficit AND the root's, capped. The
`max` is the enforcement — a scope cannot leave while the root says wait. -/
public def clusterDelay (scopeDeficit rootDeficit : Nat) : Nat :=
  min MAX_PACE_MS (max scopeDeficit rootDeficit)

/-- The cluster delay never exceeds the cap. -/
public theorem cluster_delay_le (scopeDeficit rootDeficit : Nat) :
    clusterDelay scopeDeficit rootDeficit ≤ MAX_PACE_MS :=
  Nat.min_le_left _ _

/-- The root's verdict is never dropped: the delay is at least the root's
deficit, up to the cap. This is the property that makes the ceiling real. -/
public theorem cluster_delay_ge_root (scopeDeficit rootDeficit : Nat) (h : rootDeficit ≤ MAX_PACE_MS) :
    rootDeficit ≤ clusterDelay scopeDeficit rootDeficit :=
  le_min h (le_max_right _ _)

/-- And the scope's own deficit is never dropped either. -/
public theorem cluster_delay_ge_scope (scopeDeficit rootDeficit : Nat) (h : scopeDeficit ≤ MAX_PACE_MS) :
    scopeDeficit ≤ clusterDelay scopeDeficit rootDeficit :=
  le_min h (le_max_left _ _)

/-- Two clean signals pace nothing. -/
public theorem cluster_delay_zero (s r : Nat) (h1 : s = 0) (h2 : r = 0) : clusterDelay s r = 0 := by
  unfold clusterDelay
  rw [h1, h2, Nat.max_zero]
  exact Nat.min_eq_right (Nat.zero_le MAX_PACE_MS)

/-! ## The static split, for many processes -/

/-- A scope's slice of the global budget. -/
public def split (global weight total : Nat) : Nat := global * weight / total

/-- Integer division distributes over addition from below. -/
public theorem div_add_div_le (a b d : Nat) (hd : 0 < d) : a / d + b / d ≤ (a + b) / d := by
  have h : (a / d + b / d) * d ≤ a + b := by
    rw [Nat.add_mul]
    exact Nat.add_le_add (Nat.div_mul_le_self a d) (Nat.div_mul_le_self b d)
  calc a / d + b / d = (a / d + b / d) * d / d := (Nat.mul_div_cancel _ hd).symm
    _ ≤ (a + b) / d := Nat.div_le_div_right h

/-- Generalized: the slices of a weight list sum to at most the global budget
scaled by that list's own weight, over the total. -/
public theorem sum_split_le_div (global total : Nat) (htotal : 0 < total) :
    ∀ ws : List Nat,
      (ws.map (fun w => split global w total)).sum ≤ (global * ws.sum) / total := by
  intro ws
  induction ws with
  | nil => simp [split]
  | cons w rest ih =>
    have hstep : ((w :: rest).map (fun x => split global x total)).sum
        = split global w total + (rest.map (fun x => split global x total)).sum := rfl
    rw [hstep, List.sum_cons, Nat.mul_add]
    calc split global w total + (rest.map (fun x => split global x total)).sum
        ≤ split global w total + (global * rest.sum) / total := Nat.add_le_add_left ih _
      _ ≤ (global * w + global * rest.sum) / total := by
          unfold split
          exact div_add_div_le _ _ _ htotal

/-- The partition law one level up: when the weights sum to the total, the scope
slices sum to at most the global ceiling. N endpoints do not buy N times the
budget. -/
public theorem split_sum_le_global (global total : Nat) (htotal : 0 < total) (ws : List Nat)
    (h : ws.sum = total) :
    (ws.map (fun w => split global w total)).sum ≤ global := by
  have hle := sum_split_le_div global total htotal ws
  rw [h, Nat.mul_div_cancel _ htotal] at hle
  exact hle

/-- A lone scope takes the whole budget and no more. -/
public theorem split_single (global total : Nat) (htotal : 0 < total) : split global total total = global := by
  unfold split
  exact Nat.mul_div_cancel global htotal

/-- A slice never exceeds the whole. -/
public theorem split_le_global (global weight total : Nat) (htotal : 0 < total) (h : weight ≤ total) :
    split global weight total ≤ global := by
  unfold split
  calc global * weight / total ≤ global * total / total := Nat.div_le_div_right (Nat.mul_le_mul_left global h)
    _ = global := Nat.mul_div_cancel global htotal

end CaliberCluster
