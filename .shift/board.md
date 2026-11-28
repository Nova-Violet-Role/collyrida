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
- `core.autocrlf=false`, `.gitattributes` pins LF for text; current
  zip-extracted files are committed as they are on disk (see dead ends).
- Lean home stays `D:\OPENCODE-SRC\lean-cover` (toolchain v4.36.0, Mathlib
  there). `caliber-governor/proofs/` is the shipped copy; proof edits are
  made in lean-cover, built with `LAKE_JOBS=1`, then mirrored.
- The switch for the governor is config presence, never an env var
  (`service.ts:40-52`). Numeric knobs read live from env at use time.

## Dead ends

- Verbatim LF import of the zip: 138 of 207 text files are CRLF on disk.
  Normalizing them in the first commit would have rewritten the tree
  before any work; deferred to a proven lossless CRLF-only commit
  (task: crlf-normalize).
- Running governor tests in the bare tree: missing `effect` and
  `@ai-sdk/*`; installing into the fresh repo is a separate decision
  until the monorepo gains a lockfile posture.
- A fresh second Mathlib download for the shipped proofs copy: refused;
  the declared home is reused.
