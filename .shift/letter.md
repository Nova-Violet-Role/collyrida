# Where the work stands

The collyrida repo is on `main`, git only, no remote. Eleven commits:
`2987d21` the zip as packed, `2a8e867` the witnessed baseline, `c200bb4`
the live-adapter audit, `cbfecac` the retired CRLF scare, `64242a4` the pool
guard, `9fe4167` and `a3be7d3` the Mathlib and module upgrade, `5c75c18`
the CoDel guard, `34f4532` and `4f4cceb` the billing, `e2d0512` the shipped
package's broken import paths, `9949999` the live tree restored to the
shipped caliber.

**The live tree is split, so the work can no longer touch the main
connection.** `packages/llm/src/caliber/` and `packages/llm/dist-caliber/`
are the shipped caliber, byte-equal to the pristine ancestor (45 files, 0
differing) and left alone. The evolved engine now has its own home:
`packages/llm/src/collyrida/` compiled into `packages/llm/dist-collyrida/`
by `packages/llm/tsconfig.collyrida.json`. The cpa-gui entry in
`opencode.jsonc` points at the collyrida build; Refuseless still points at
`dist-caliber/` and was not touched.

**Two controls hold that split in place.**
`packages/llm/caliber-freeze.json` records the sha256 of every file in the
frozen build and `test/caliber-freeze.test.ts` fails if any of them
changes (4 pass / 0 fail, measured). `test/caliber-live-sync.test.ts`
compares the live copy against the repository's fork tree file by file and
fails if they drift (measured: 15 files, 0 differing). Both files exist in
both homes and pass in both (8 pass / 0 fail each).

**The billing settlement works, and it was measured on the real endpoint.**
The provider reports 603 tokens for a probe turn; the model scope was
charged exactly 386 in one run and 386 equalled the SDK's own reported
total in another. The earlier reading of 27 came from the ENDPOINT scope
(the fetch seam's request estimate), not the model scope: the probe reads
the endpoint scope, the settlement lands on the model scope. Both facts
hold — and together they are the double charge: the endpoint scope keeps
its request estimate (24-27 tokens, the prompt half) while the model scope
carries the whole bill, so the two scopes together exceed the bill.

**The cost cause is still open and it is the most important thing.**
My partner measured the governed path raising the provider bill by about
70%. Four offline probes ruled out what they could: the request body is
byte-identical between the arms on the non-streaming path; the streaming
path differs by exactly one field (`stream_options.include_usage`); an
aborted stream asks the provider once in both arms; a slow provider with a
tight timeout asks once in both arms. What remains unmeasured is whether
asking for usage changes what the GATEWAY serves upstream. Until that is
measured the cause is a finding, not a conclusion.

**The Lean state.** The proofs live in `D:\OPENCODE-SRC\lean-cover`
(toolchain v4.36.0, Mathlib there, `LAKE_JOBS=1`); `caliber-governor/proofs/`
is the shipped mirror, hash-verified, never a build site. All nine cover
files are modules with `public import Mathlib`; the axiom audit prints 35
theorems on `propext` / `Classical.choice` / `Quot.sound` only, no
`sorryAx`, no custom axiom. `lake build` completes 18272 jobs, exit 0.

**Next, in order.**
1. The usage A/B against the operator's own endpoint — the same prompt,
   with and without `includeUsage`, comparing the provider's reported
   output tokens. Free: the cpa-gui proxy is local. This decides whether
   the billing work is safe to ship.
2. Then the double charge: the endpoint scope's request estimate should
   not be counted beside the model scope's bill.
3. Then the three profiles (low cost, fork side, provider side) as
   declared data rather than code forks.
4. Then the docs and figures lane: the org README voice, the citations,
   the twelve figures re-rendered from measured numbers.
5. Then the runner: the two zips and the GitHub Actions dispatch.

**Unverified:** the usage A/B, the cost cause, the org README voice, the
figures re-rendered from the evolved engine, live behaviour with the
evolved engine on the cpa-gui entry, the two zips from the runner, and
everything past a push that has not happened.
