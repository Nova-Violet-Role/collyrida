<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Provider evaluation

Seven figures, seven measurement files, one rule: **every number drawn is a
number that came out of the real modules.** Nothing is typed in by hand, so a
figure cannot drift from the run that produced it.

```
prov-fleet.json      the fleet ceiling under 1, 2, 4, 8 endpoints, two arms
prov-split.json      static slices per weight set, plus one skewed replay
prov-demote.json     the loss replay: demotion, refusal, cooldown return
prov-window.json     the window through clean, ramp, loss burst, recovery
prov-longrun.json    long run at growing context: storm vs paced fleet
prov-report.json     operator view at three checkpoints, omission proved
prov-ledgers.json    six turns: charged delta vs bill, plus the pre-fix turn
svg/                 seven figures, seven distinct visual grammars
```

The provider is a MODEL wherever a provider appears: it sustains a rate, its
latency rises with load, and it returns 429 past a ceiling. Time is virtual
wherever time passes. Both are stated in the JSON so a reader can never mistake
the loss figures for observed production loss.

---

# What the figures claim

| figure | claim |
|---|---|
| 01 | separate governors lose 0 → 95 sends as endpoints grow 1 → 8; one root loses none and settles toward the budget |
| 02 | static slices never sum past the whole; skew strands 15000 while 15000 goes unmet |
| 03 | demotion at exactly 3 failures; the last healthy endpoint is refused demotion and the pool always yields |
| 04 | the window 1 → 16 → 4 → 7 through all four modes at the provider's rate |
| 05 | unpaced: 189 refusals and 63 lost turns at 2.5x arrivals; paced: zero and zero at exactly the work |
| 06 | 40 lines and 9 families at every checkpoint; empty input renders `# EOF` alone |
| 07 | every settled turn charges exactly its bill; the 604/628 point is the recorded pre-fix turn |

---

# Reproducing

```bash
cd Caliber-Provider-SDK

bun eval/caliber-prov-fleet.mjs     # -> prov-fleet.json    (PROV-FLEET-OK)
bun eval/caliber-prov-split.mjs     # -> prov-split.json    (PROV-SPLIT-OK)
bun eval/caliber-prov-demote.mjs    # -> prov-demote.json   (PROV-DEMOTE-OK)
bun eval/caliber-prov-window.mjs    # -> prov-window.json   (PROV-WINDOW-OK)
bun eval/caliber-prov-longrun.mjs   # -> prov-longrun.json  (PROV-LONGRUN-OK)
bun eval/caliber-prov-report.mjs    # -> prov-report.json   (PROV-REPORT-OK)
bun eval/caliber-prov-ledgers.mjs   # -> prov-ledgers.json  (PROV-LEDGERS-OK)
bun eval/caliber-prov-render.mjs    # -> svg/*.svg          (PROV-SVG-OK)
bun eval/caliber-prov-verify.mjs    # -> geometry, content, traceability, grammar (PROV-SVG-VERIFY OK)
```

`caliber-prov-verify.mjs` is the instrument that replaces looking at the
figures: every coordinate against the canvas, no empty text, each figure
carrying the marks its grammar needs, **no two figures sharing a grammar**, and
every figure embedding a number traceable to the measurement JSON.

## What this does not claim

- **The provider is modelled** wherever one appears, not observed production.
- **The debt floor bounds the long run**: a single send larger than what the
  10 s pace cap can repay (10 000 tokens at 60 000 tpm) outruns the bucket and
  the provider refuses again. Measured, not derived. See the header of
  `caliber-prov-longrun.mjs`.
- **The pre-fix point is history**: the 604/628 turn in figure 07 comes from the
  user side's `eval-billing.json`, recorded before the accounting repair. It is
  labeled as such in the JSON and the figure.
