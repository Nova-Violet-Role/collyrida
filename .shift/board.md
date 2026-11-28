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
  byte-identical across live tree, governor and fork (sha256 witnessed);
  a port-back lands in all three and the hash equality is re-checked.
- Git only, never `gh`, for repo work. Remote, licence and push posture
  are decided by my partner; nothing is pushed until then.
- Built `dist/` and `dist-caliber/` are tracked: the loader imports the
  compiled module and the release zips ship it as built.
- `core.autocrlf=false`, `.gitattributes` pins LF for text; the zip tree
  is already LF — 0 CR bytes across 227 tracked text files, measured with
  a dirty-file control. New writes verify per-file anyway.
- Lean home stays `D:\OPENCODE-SRC\lean-cover` (toolchain v4.36.0, Mathlib
  there). `caliber-governor/proofs/` is the shipped copy; proof edits are
  made in lean-cover, built with `LAKE_JOBS=1`, then mirrored.
- The switch for the governor is config presence, never an env var
  (`service.ts:40-52`). Numeric knobs read live from env at use time.
- Every cover file is a MODULE: `module` first, `public import Mathlib`,
  `public` on the declarations. Without it the axiom audit cannot read the
  theorems from another file; with it, an exported theorem may not unfold
  a definition whose body is private, so `rfl` becomes `simp [def]`.
- A subject lives in ONE module: the CoDel guard sits beside the CoDel
  pace rule in `Caliber.lean` because a cross-module body cannot be
  unfolded.
- The live tree at `D:\OPENCODE-SRC\opencode-dev` is NOT a git repository
  (no `.git`, measured). The collyrida repo is the versioned truth; the
  live tree is synced from it and verified by sha256.
- The live tree carries the SHIPPED caliber (the backup zip's fork), not
  the evolved one: my partner found the governed path had raised the
  provider bill and asked for the pre-evolution wiring back. The evolved
  engine and its tests live in the workbench copy at
  `D:\OPENCODE-SRC\OPENCODE-SRC\opencode-dev\packages\llm` and in
  collyrida. Live tree measured green after the restore: typecheck exit 0,
  llm 78/78, opencode 13/13, dummy DUMMY-GREEN.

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
- The billing change went live in the operator's own tree before the
  cost question was settled: the governed path raised the provider bill
  by about 70%. The live tree was restored from the backup zip; the
  cause was never isolated, so the mechanism stays open as a finding,
  not a conclusion.
