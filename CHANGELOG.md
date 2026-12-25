<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Changelog

All notable changes to Collyrida are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
semantic versioning. Both drivers version together.

## [Unreleased] — 1.0.2 in preparation

### Fixed

- `Cluster.split` clamped its weights only in the documentation: with
  weights `[100, -50]` it handed out a slice of 120 000 from a 60 000
  budget, and a NaN weight produced NaN slices. Weights now clamp as
  `weightOf` clamps them, with regression tests.
- A NaN envelope budget nested to a NaN pool and silently disabled
  pacing (every delay computed to zero). A non-finite declaration is
  now no declaration, and a negative one tightens to zero.
- A NaN or infinite provider bill permanently poisoned the charge
  counters. The governor now admits only usable counts at pace,
  settle and forgive; an unusable bill is no report and the estimate
  stands.

### Changed

- The printed counts (tests passing, proof prints and roots) are now
  written by one measured source, `scripts/measure-counts.mjs`, and
  CI fails on drift.
- The proof site lives in this tree (`Caliber-Provider-SDK/proofs/`)
  and builds here; the pacing core's algebra was re-formalised from
  the TypeScript in six fragments (see `proofs/METHOD.md` §9), and
  the eleven legacy roots they supersede were retired. Both suites
  now run green on any machine: cross-checkout comparisons are
  opt-in by environment variable.
- The settle rule is stated exactly in the code as its proof:
  a turn ends charged `max(estimate, billed)`.

## [1.0.1] — 2026-12-25

- README verify instructions matched to the public tree.

## [1.0.0] — 2026-12-24

- First release: the user driver and the provider driver over one
  engine (YeAH window law, CAKE fair share, CoDel pacing), the
  measured evaluation, and the Lean proof cover with its axiom
  receipt.

[Unreleased]: https://github.com/Nova-Violet-Role/collyrida/compare/caliber-user-sdk-v1.0.1...HEAD
[1.0.1]: https://github.com/Nova-Violet-Role/collyrida/releases/tag/caliber-user-sdk-v1.0.1
[1.0.0]: https://github.com/Nova-Violet-Role/collyrida/releases/tag/caliber-user-sdk-v1.0.0
