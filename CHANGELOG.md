<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Changelog

All notable changes to Collyrida are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
semantic versioning. Both drivers version together.

## [Unreleased]

## [1.0.3]: 2026-12-25

Registry and documentation release; no behavior change.

- JSR packages now publish the TypeScript sources (sources import
  with `.ts` specifiers; the builds rewrite them to `.js` via
  `rewriteRelativeImportExtensions`, so dist output is unchanged).
  Six slow-type gaps were annotated, every entrypoint gained a
  module doc, and symbol documentation went from 70% to 100%.
- Registry licence metadata names `AGPL-3.0-only`, the strictest
  component, because JSR cannot express a conjunctive grant; the
  triple in the file headers and `LICENSING.md` is the actual
  licence, and each package README now says so.
- CI gained the Deno gate: dependency install plus
  `deno publish --dry-run` (type check and slow-types refusal) for
  all three packages on every push.
- Regile 0.1.2 aligns its manifests and gains a typed entrypoint
  declaration.

## [1.0.2]: 2026-12-25

### Added

- Real package exports maps and JSR manifests for both drivers
  (`@nova-violet-role/caliber-user-sdk`,
  `@nova-violet-role/caliber-provider-sdk`) plus `@nova-violet-role/regile`
  at its own 0.1.0. The built output is measured running on Node 20+,
  Bun 1+ and Deno 2; before this release it used extensionless module
  specifiers only Bun could resolve.
- Provider `INSTALL.md` and `AI-INSTALL.md`, quickstarts for both
  drivers (`docs/quickstart-*.md`, every snippet executed before
  printing), a generated API reference (`docs/api-*.md`), `CHANGELOG.md`,
  `SECURITY.md`, `CONTRIBUTING.md`, issue templates, and CI gates for
  typechecking, the Lean proof site and its axiom base.
- The public surface is defined by the declared entry points:
  44 runtime names, measured against the profile by a test that runs
  everywhere.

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

## [1.0.1]: 2026-12-25

- README verify instructions matched to the public tree.

## [1.0.0]: 2026-12-24

- First release: the user driver and the provider driver over one
  engine (YeAH window law, CAKE fair share, CoDel pacing), the
  measured evaluation, and the Lean proof cover with its axiom
  receipt.

[Unreleased]: https://github.com/Nova-Violet-Role/collyrida/compare/caliber-user-sdk-v1.0.2...HEAD
[1.0.2]: https://github.com/Nova-Violet-Role/collyrida/releases/tag/caliber-user-sdk-v1.0.2
[1.0.1]: https://github.com/Nova-Violet-Role/collyrida/releases/tag/caliber-user-sdk-v1.0.1
[1.0.0]: https://github.com/Nova-Violet-Role/collyrida/releases/tag/caliber-user-sdk-v1.0.0
