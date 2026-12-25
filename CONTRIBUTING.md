<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Contributing to Collyrida

## Before anything: measure

This repository's rule is that a number printed anywhere in it was
measured, and a claim about behavior was probed. Before proposing a
change, run the thing and quote what it printed. A bug report with a
measured reproduction (inputs, output, exit code) is worth more than
a theory.

## Setup

```sh
cd Caliber-User-SDK && bun install
cd ../Caliber-Provider-SDK && bun install
```

Node 20+ and Bun are the tested runtimes. The Lean proofs need elan;
the toolchain is pinned in `Caliber-Provider-SDK/proofs/lean-toolchain`.

## The checks every change must pass

```sh
cd Caliber-User-SDK && bun test          # user suite
cd ../Caliber-Provider-SDK && bun test   # provider suite
node scripts/measure-counts.mjs --check  # no printed number may drift
```

If your change moves a printed count, run
`node scripts/measure-counts.mjs --write` and commit what it writes —
never edit a count by hand. Translated guides carry the same proof
line; the script tells you when one needs its digits updated.

For proof changes, from `Caliber-Provider-SDK/proofs/`:

```sh
lake exe cache get
LAKE_JOBS=1 lake build
lake env lean AxiomAudit.lean
```

`proofs/METHOD.md` is the method: model the operation the language
performs, hunt the counterexample before the proof, and port every
successful proof back into the TypeScript. A proof that stops at the
model is not done.

## How work lands

- One concern per branch, named for it (`lean/<fragment>`,
  `p1/<concern>`…), opened as a pull request against the current
  integration branch or `main`.
- The PR description carries the test plan with the actual outputs:
  the failing test before, the green after, exit codes read directly.
- New files carry the licence header in the repository's conjunctive
  triple form (`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`); CI
  runs REUSE lint and will fail without it.
- The two drivers' engines are the same files apart from licence
  headers — a change to `src/caliber/…` lands in both copies or the
  PR explains why not.
- Tests that compare this tree against another checkout or a linked
  build must be opt-in by environment variable, so the suites are
  green on any machine. A test that only passes on a specific disk
  is a defect, not a test.

## Reporting issues

Bugs: the driver and version, the smallest reproduction you can make,
what you measured, and what you expected instead. Feature ideas are
welcome as issues too — say what behavior you need and how you would
measure that you got it.

## Licence of contributions

Contributions are accepted under the repository's licence, the
conjunctive triple stated in `LICENSING.md`: AGPL-3.0-only **and**
GPL-3.0-only **and** EUPL-1.2, all three at once. If that does not
work for you, open an issue to talk before writing code.
