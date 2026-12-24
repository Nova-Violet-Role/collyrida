---
description: Govern this tree with the Regile triple-license cover (REUSE 3.3)
---

Run the Regile governed licensing procedure from `skills/regile/SKILL.md`
against the current working tree, steps 0 through 8 in order: project
cover, LICENSES trio, REUSE.toml, per-file headers, full coverage sweep,
compliance check, SBOM, badge run, CI gate.

Rules that carry the run: cover first, headers win ties, most-specific
wins, full coverage or the run is red, conjunctive expression only.

The badge registration step always waits for the user's name, email, and
explicit go-ahead. Never invent owner identity, never register silently.
