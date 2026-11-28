# Where the work stands

The collyrida repo exists and has its first commit: `2987d21` on `main`, made
with git only, holding the zip exactly as packed — `caliber-governor/` and
`caliber-fork/` — plus `.gitattributes`, `.gitignore`, and these records.
`core.autocrlf=false`; no remote yet; licence and push posture are my
partner's to call.

Measured so far:

- Zip: 219 files from `caliber-governor.zip` (737255 bytes), none empty, no
  backups, no `node_modules`. Core `src/caliber` is sha256-identical across
  the live tree, the governor, and the fork, 11 of 11 files.
- Live math suite `caliber.test.ts` is 33/33 green today. The bare governor
  tree cannot run its own tests yet: `effect` and `@ai-sdk/*` are missing.
- The zip is CRLF-heavy: 138 of 207 text files carry CR bytes. They are
  committed as they are; the LF conversion is its own proven commit later.
- Lean toolchain v4.36.0, declared home `D:\OPENCODE-SRC\lean-cover`. The
  shipped proofs copy builds against it; it is not a second Mathlib.
- One code-versus-comment defect is witnessed: `pool.ts` says the last
  healthy endpoint is never demoted, but `reportLoss` demotes it anyway and
  only the `pick` fallback saves routing. The pool alignment cycle is planned
  and waiting on `baseline-drift`.

Next, in order: the baseline-drift matrix (tests, lake build, dummy), the
CRLF commit, then the Lean evolution cycles with port-back — pool first.

Unverified: full adapter/test/dist drift, current `lake build` state,
dummy green, org README voice, live provider behavior after config, push
and GitHub runner behavior. The counts quoted in the READMEs are the
previous author's measurements until we witness them ourselves.
