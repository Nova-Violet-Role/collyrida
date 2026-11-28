# Board

## Goal

Collyrida (Caliber): two deliverables, one engine, under one git roof.
`caliber-governor/` is the standalone provider SDK; `caliber-fork/` is the
opencode-src integration. Evolve both with Lean4 proof and port-back,
configure the live adapter at its best, measure everything, render the
figures, and release as one Nova-Violet-Role repo with the runner
dispatching the two zips that already live as the two trees.

## Decisions

- One repo, two trees, same engine. Core `src/caliber` files are
  byte-identical across the repository's fork tree and the governor
  (sha256 witnessed); a port-back lands in both and the equality is
  re-checked by `caliber-live-sync.test.ts`.
- Git only, never `gh`. No remote yet; licence and push posture are my
  partner's to call.
- Built `dist/` and `dist-caliber/` are tracked: the loader imports the
  compiled module and the release zips ship it as built.
- `core.autocrlf=false`, `.gitattributes` pins LF for text; the zip tree
  is already LF — 0 CR bytes across 227 tracked text files, measured with
  a dirty-file control.
- Lean home stays `D:\OPENCODE-SRC\lean-cover` (toolchain v4.36.0, Mathlib
  there). `caliber-governor/proofs/` is the shipped mirror, verified by
  hash; it is NEVER a build site — building there started a second
  Mathlib download (718 MB) and crashed the shell.
- Every cover file is a MODULE: `module` first, `public import Mathlib`,
  `public` on the declarations. Without it the axiom audit cannot read the
  theorems from another file; with it, an exported theorem may not unfold
  a definition whose body is private, so `rfl` becomes `simp [def]`.
- A subject lives in ONE module: the CoDel guard sits beside the CoDel
  pace rule in `Caliber.lean` because a cross-module body cannot be
  unfolded.
- **The main provider's build is frozen.** `packages/llm/dist-caliber/`
  is byte-equal to the pristine ancestor (45 files, 0 differing, measured).
  `packages/llm/caliber-freeze.json` records the sha256 of every file and
  `test/caliber-freeze.test.ts` fails if any of them changes. Updating the
  main provider is a deliberate act: rebuild it and rewrite the manifest
  in the same commit.
- **The collyrida work has its own home in the live tree**:
  `packages/llm/src/collyrida/` compiles to `packages/llm/dist-collyrida/`
  by `packages/llm/tsconfig.collyrida.json`. The cpa-gui entry points
  there; Refuseless still points at `dist-caliber/` and is untouched.
- The live tree at `D:\OPENCODE-SRC\opencode-dev` is NOT a git repository
  (no `.git`, measured). The collyrida repo is the versioned truth; the
  live tree is synced from it and verified by sha256.
- The switch for the governor is config presence, never an env var
  (`service.ts:40-52`). Numeric knobs read live from env at use time.

## Dead ends

- A false reading claimed 138 of 207 zip files were CRLF. Re-measured:
  0 CR bytes in 227 tracked text files, the counter tripping on a
  deliberately dirtied copy, and the zip-raw extract hash-equal to the
  committed file. The normalization task closed with nothing to convert;
  the first reading was a blind instrument and is retired.
- Running governor tests in the bare tree: missing `effect` and
  `@ai-sdk/*`; the live tree is where the suites run.
- A fresh second Mathlib download for the shipped proofs copy: refused;
  the declared home is reused.
- Running `lake build` inside the shipped proofs copy started a second
  Mathlib download (718 MB) and crashed the shell. The second home was
  deleted. The proofs copy is a MIRROR verified by hash, never a build
  site.
- A separate `CaliberCodel.lean` module for the CoDel guard: dropped. An
  exported theorem may not unfold another module's definition body, so
  the guard joined the pace rule in `Caliber.lean`.
- A `node_modules` junction inside the collyrida repo: removed. The
  loader resolves the provider's dependencies from the package that
  holds it, so the collyrida build compiles inside the live package
  instead.
- A workbench copy at `D:\OPENCODE-SRC\OPENCODE-SRC\opencode-dev\...`:
  it existed briefly and is gone; the evolved engine now lives in the
  repository and in `packages/llm/src/collyrida/`.
