-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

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
