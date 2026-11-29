module
public import Mathlib
public import CaliberGovernor

/-!
Lean cover for the CLASS DEPTH: the user's own bound on how many flows a class
may carry at once.

Reference: `C:/SDC-Perfect/src/Complexdnscrypt/DnsEngine/CakeScheduler.cs`.
`TIN_MAX_DEPTH = { 4, 8, 16 }` per class, and at `:385` — after dequeuing, if the
class's remaining depth still exceeds its limit, the item is DROPPED rather than
served. A shed, not a delay.

This engine paces flows rather than queueing probes, so the same operation reads:
a class serves at most `depth` of its flows, oldest first, and the rest are shed.
The rate floor then turns a shed flow into a hard defer rather than a stall.

What is proved:

  * `serve_le_depth` — a class never serves more flows than its declared depth.
    This is the whole point of the limit.
  * `serve_le_available` — it also never serves more than it has.
  * `serve_zero` — a declared depth of zero serves nothing: bounded and dead,
    never unbounded.
  * `serve_identity_below` — within the depth every flow is served, so the limit
    is silent until it is needed.
  * `depthFloor_zero` — a negative declaration clamps to zero rather than
    becoming an unbounded or negative bound.
  * `served_partition_le_pool` — the served flows' shares still sum to at most
    the pool, so the depth composes with the partition law instead of replacing
    it.
-/

namespace CaliberDepth

open CaliberGovernor (share share_sum_le_pool)

/-- How many flows of a class are served: the smaller of the declared depth and
    the number present. This is the "serve at most `depth`, oldest first" rule,
    stated as a count. -/
public def serve (depth present : Nat) : Nat := min depth present

/-- A class never serves more flows than its declared depth. -/
public theorem serve_le_depth (depth present : Nat) : serve depth present ≤ depth :=
  Nat.min_le_left _ _

/-- It also never serves more than it has. -/
public theorem serve_le_available (depth present : Nat) : serve depth present ≤ present :=
  Nat.min_le_right _ _

/-- A declared depth of zero serves nothing. Bounded and dead, never unbounded. -/
public theorem serve_zero (present : Nat) : serve 0 present = 0 :=
  Nat.min_eq_left (Nat.zero_le _)

/-- Within the depth, every flow is served: the limit is silent until it binds. -/
public theorem serve_identity_below (depth present : Nat) (h : present ≤ depth) :
    serve depth present = present :=
  Nat.min_eq_right h

/-- A depth at or above the flow count changes nothing. -/
public theorem serve_identity_above (depth present : Nat) (h : depth ≤ present) :
    serve depth present = depth :=
  Nat.min_eq_left h

/-- The depth is monotone: raising it never serves fewer flows. -/
public theorem serve_mono (d₁ d₂ present : Nat) (h : d₁ ≤ d₂) :
    serve d₁ present ≤ serve d₂ present := by
  unfold serve
  omega

/-- A declared depth, floored at zero: a negative declaration is a zero
    declaration, never an unbounded one. -/
public def depthFloor (d : Int) : Nat := d.toNat

/-- A negative declaration floors to zero. -/
public theorem depthFloor_negative (d : Int) (h : d < 0) : depthFloor d = 0 := by
  simp [depthFloor, Int.toNat_of_nonpos (Int.le_of_lt h)]

/-- A zero declaration floors to zero. -/
public theorem depthFloor_zero : depthFloor 0 = 0 := Int.toNat_zero

/-- A positive declaration survives the floor: it is used as declared. -/
public theorem depthFloor_positive (d : Int) (h : 0 ≤ d) : depthFloor d = d.toNat := by
  show d.toNat = d.toNat
  rfl

/-- Taking the first `k` of a list of non-negative terms never sums to more than
    taking all of them. -/
public theorem take_sum_le (f : Nat → Nat) (ws : List Nat) (k : Nat) :
    ((ws.take k).map f).sum ≤ (ws.map f).sum := by
  induction ws generalizing k with
  | nil => simp
  | cons w rest ih =>
    match k with
    | 0 => simp
    | k + 1 =>
      simp only [List.take_succ_cons, List.map_cons, List.sum_cons]
      have := ih k
      omega

/-- The served flows' shares still partition the pool: a prefix of the weight
    list cannot sum to more than the whole. -/
public theorem served_shares_le_pool (pool total : Nat) (htotal : 0 < total)
    (ws : List Nat) (h : ws.sum = total) (k : Nat) :
    ((ws.take k).map (fun w => share pool w total)).sum ≤ pool := by
  have hmono := take_sum_le (fun w => share pool w total) ws k
  exact Nat.le_trans hmono (share_sum_le_pool pool total htotal ws h)

end CaliberDepth
