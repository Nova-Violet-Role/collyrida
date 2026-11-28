# Where the work stands

The collyrida repo exists on `main` with nine commits, git only, no remote:
`2987d21` the zip as packed, `2a8e867` the witnessed baseline, `c200bb4`
the live-adapter audit, `cbfecac` the retired CRLF scare, `64242a4` the pool
guard, `9fe4167` and `a3be7d3` the Mathlib and module upgrade, `5c75c18` the
CoDel guard, `34f4532` and `4f4cceb` the billing, `e2d0512` the shipped
package's broken import paths.

**The live tree was restored.** My partner measured the governed path had
raised the provider bill by about 70% and asked for the pre-evolution
wiring back. The seven files the fork had changed in
`opencode-dev/packages/llm/src/caliber` are now byte-equal to the backup
zip's fork (`codel.ts`, `governor.ts`, `pool.ts`, `types.ts`, `service.ts`,
`adapter/caliber-adapter.ts`, `adapter/provider-openai-compatible.ts`), the
live `dist-caliber` was rebuilt from them, and the live tree measures green:
typecheck exit 0, llm 78/78, opencode 13/13, dummy DUMMY-GREEN.

**The evolved work is not lost.** It lives in three places, all measured:
- this repo, in git, on `main`;
- the workbench copy at
  `D:\OPENCODE-SRC\OPENCODE-SRC\opencode-dev\packages\llm` — the evolved
  source, the evolved tests and the evolved compiled output, ready to
  continue;
- the fork tree here, `caliber-fork/`, which carries the same engine.

**The cost mechanism was not isolated.** Four offline probes, all free,
ruled out what they could: the request body is byte-identical between the
arms on the non-streaming path; the streaming path differs by exactly one
field (`stream_options.include_usage`); an aborted stream asks the provider
once in both arms; a slow provider with a tight timeout asks once in both
arms. What remains unmeasured is whether asking for usage changes what a
GATEWAY serves upstream — the one free A/B still to run, against the
operator's own endpoint. Until that is measured the cause is a finding, not
a conclusion.

Next, when my partner returns: run the usage A/B, then the three profiles
(low cost, fork side, provider side) as declared data rather than code
forks, then the docs and figures lane, then the runner.

Unverified: the usage A/B, the cost cause, the org README voice, live
behaviour with the evolved engine, the two zips from the runner, and
everything past a push that has not happened.
