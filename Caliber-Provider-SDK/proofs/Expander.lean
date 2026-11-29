module
/-
  The context expander: a display-only transform of the context mark.

  The real window still governs every decision — the shift mark, the handoff,
  compaction. Only the number the model reads is scaled. These theorems state
  the three properties that keep that display honest:

  * at factor 1 the display is the measurement itself;
  * the display never reports a limit below the real one;
  * the display never reports less remaining budget than reality.

  The last one is the safety property of the whole feature: a model must never
  be told it has less room than it has.
-/

namespace Expander

/-- The limit the model is shown, given the real limit and an expansion factor. -/
public def displayLimit (limit factor : Nat) : Nat :=
  max limit (limit * factor)

/-- Room left, as the context line reports it. -/
public def remaining (tokens limit : Nat) : Nat :=
  limit - tokens

/-- Percent used, as the context line reports it. -/
public def percent (tokens limit : Nat) : Nat :=
  tokens * 100 / limit

public theorem displayLimit_identity (limit : Nat) : displayLimit limit 1 = limit := by
  simp [displayLimit]

public theorem displayLimit_ge (limit factor : Nat) : limit ≤ displayLimit limit factor := by
  unfold displayLimit
  exact Nat.le_max_left limit (limit * factor)

public theorem remaining_ge (tokens limit factor : Nat) :
    remaining tokens limit ≤ remaining tokens (displayLimit limit factor) := by
  unfold remaining displayLimit
  omega

public theorem percent_le (tokens limit factor : Nat) :
    percent tokens (displayLimit limit factor) ≤ percent tokens limit := by
  unfold percent displayLimit
  by_cases h : limit = 0
  · simp [h]
  · exact Nat.div_le_div_left (Nat.le_max_left limit (limit * factor)) (Nat.pos_of_ne_zero h)

/-- At factor 1 every reported number is the measured one. -/
public theorem display_is_measurement (tokens limit : Nat) :
    displayLimit limit 1 = limit ∧
      remaining tokens (displayLimit limit 1) = remaining tokens limit ∧
      percent tokens (displayLimit limit 1) = percent tokens limit := by
  refine ⟨displayLimit_identity limit, ?_, ?_⟩
  · simp [displayLimit_identity]
  · simp [displayLimit_identity]

/-- `remaining` floors at zero exactly when the tokens reach the limit, which is
    the `Math.max(0, …)` clamp the shift hint relies on. -/
public theorem remaining_eq_zero_iff (tokens limit : Nat) : remaining tokens limit = 0 ↔ limit ≤ tokens := by
  unfold remaining
  exact Nat.sub_eq_zero_iff_le

/-- The shift hint renders the same three quantities as the context line. This
    binds them: the displayed remaining budget is never smaller than the real
    one, and the displayed percent is never larger than the real one. -/
public theorem hint_display (tokens limit factor : Nat) :
    remaining tokens limit ≤ remaining tokens (displayLimit limit factor) ∧
      percent tokens (displayLimit limit factor) ≤ percent tokens limit := by
  exact ⟨remaining_ge tokens limit factor, percent_le tokens limit factor⟩

end Expander
