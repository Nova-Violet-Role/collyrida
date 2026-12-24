-- Nova and Violet, as a theorem that builds (README citation II).
-- FRAMING over measured content: the two voices agree on the bill, and the
-- bill is the December measurement (604 charged against 604 billed,
-- Caliber-User-SDK/eval/eval-billing.json).

inductive Voice
  | nova
  | violet

def charge : Voice → Nat
  | .nova => 604
  | .violet => 604

theorem nova_violet_agree : charge .nova = charge .violet := rfl
