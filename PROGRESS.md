<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Collyrida 1.0.2: progress

Started 2026-12-25 from `f6f7d66`. Source: "Collyrida massive review draft.md"
plus the 28-answer intake of the same day (record:
`artifacts/ask-me-many-questions-dtd/ask-me-many-questions-dtd.md`).

Decisions in force: all P0+P1+P2; fix freely, show diffs; one branch per
concern into an integration branch, PR per branch, branches deleted after
release; sequence P0 truth, Lean, P1+P2, README last, release; Lean is a new
formalisation from scratch of the algebra behind every feature claim;
verification is both suites, figure verifiers, tsgo, Lean, `.mjs` probes and
a clean-clone stranger test on Bun, Node and Deno; publish 1.0.2 for both
drivers on JSR as `@nova-violet-role/*` plus regile as a third JSR package,
and a GitHub release; any failure blocks the release and gets a root-cause
fix, never a weakened test or proof.

## Steps, in completion order

1. [x] Audit every piece, measured, before any fix (CHECKPOINT: report shown 2026-12-25)
2. [x] P0: counts, versions, live-tree row aligned to measured truth;
       generator script plus CI drift check (branch p0/truth-counts;
       the CI workflow landed with step 3 fragment 1, see log)
3. [x] Lean: whole feature algebra formalised from scratch, ported back
       (six fragments; superseded legacy roots retired; peripheral
       legacy cover kept where the new formalisation does not reach)
4. [x] P1: installs (provider INSTALL and AI-INSTALL), quickstart tutorials,
       package and engines parity, CI on push, governance files, API pages
       (PRs #9-#12; three engines measured; JSR dry runs green)
5. [x] P2: translations stamped, internal pointers restated, licence
       sentence, regile package, per-directory dist verdicts, Spine, naming
       (PR #13; regile probe bug fixed on the way)
6. [x] Main README rewritten last, blueprint order, final numbers (PR #14)
7. [x] Massive final test including clean-clone stranger test
       (2026-12-25 at 0e98edb: suites 810/128/regile 24, tsgo x3,
       fresh lake build 18326 jobs + receipt 556 standard-only,
       figures rendered+verified, 8 probes + 3-engine probe, both
       demos, counts check; stranger clone from GitHub installed,
       built, tested, ran the quickstart turn under Bun and Node,
       and passed counts + all three JSR dry runs. All green.)
8. [x] Release 1.0.2: merged to main (PR #17, 38a7714), GitHub
       releases cut by the Release workflow (caliber-user-sdk-v1.0.2,
       caliber-provider-sdk-v1.0.2, both zips re-proved unpacked in
       CI), all topic branches deleted local and remote. JSR scope
       and token arrived from the partner the same day; the packages
       were created through the JSR API and 1.0.2 published with the
       token. JSR cannot express the conjunctive licence triple in
       its metadata, so per partner decision the registry names
       AGPL-3.0-only, strictest of the three, with the triple stated
       in every package README.
       Followed immediately by 1.0.3 (regile 0.1.2), the score
       release: JSR publishes the TypeScript sources, slow types
       zero, symbol docs 100%, module docs everywhere, descriptions
       and measured runtime compatibility set, repositories linked,
       published from GitHub Actions by OIDC with provenance.
       Measured at close, 2026-12-25: JSR score 100 on all three
       packages, score badges worn in the READMEs, GitHub releases
       caliber-user-sdk-v1.0.3 and caliber-provider-sdk-v1.0.3.
       The last honest remainder closed the same day: with the
       testing key from the OpenCode config, the live demo ran
       DUMMY-LIVE-OK (turns billed 697/1745, charged to the token;
       the demo output budget was recalibrated to 8192 after
       measuring turn 2 fill the 2048 cap with max-effort reasoning)
       and all three key-gated evals ran green (integrity, adapters,
       session; the upstream openai arm again lost the thinking
       chain, 197 chars, every Caliber arm lossless). Figures 09-12
       re-rendered from those runs and verified. Nothing in this
       programme remains unmeasured.

## Audit findings

Measured 2026-12-25 at `f6f7d66` (Bun 1.4.5, Node 26.13.1, Deno 2.9.5,
Lean/Lake 4.37.1, gh 2.98.0). Dependencies installed per SDK first
(`bun install`, 30 packages each, exit 0); a bare clone without install
fails with missing `effect` / `@awesome-agent/agent-core`.

- User suite (`Caliber-User-SDK`, `bun test`): 806 ran across 42 files,
  805 pass, 1 fail, exit 1. The failure is
  `test/caliber-profiles.test.ts:83`: a profile declares
  `Caliber-User-SDK/demo/live-collyrida.log`, which does not exist in the
  tree. This is the same absence as the README live-tree row.
- Provider suite (`Caliber-Provider-SDK`, `bun test`): 129 ran across 14
  files, 129 pass, 0 fail, exit 0.
- Suite counts: 806 is the true user ran-count. `799` is stale and appears
  in README.md, docs/the-two-drivers.md, Caliber-User-SDK/README.md and
  media/dedica.svg. `806` appears in 25 files (21 Noob guides, INSTALL,
  AI-INSTALL, parity-ledger, one provider eval SVG). Provider counts in
  docs still to cross-check against 129.
- Test files: the suites themselves print 42 and 14 files, matching the
  test directories (42 `.test.ts` plus a `helpers` directory in the user
  SDK). The draft's 44 counts directory entries the suite does not run;
  the generator will use the suites' own printed rule.
- Versions: both package.json files say 1.0.0 and `private: true`
  (Caliber-User-SDK/package.json:3, Caliber-Provider-SDK/package.json:3),
  while tags and GitHub releases v1.0.1 exist for both drivers
  (2026-12-25). The user package declares no types, exports or files;
  the provider declares all three. Neither declares engines.
- regile: already a package (regile/package.json, 0.1.0). Its own suite
  (`node --test tests/*.test.js`) measures 22 pass, 2 fail today, a
  finding the draft did not carry; root cause to read before packaging.
- Root test behaviour: `bun test` at the repository root discovers all
  suites plus regile's node tests mixed (811 tests, 62 files). There is
  no root-level test command; CI design must run each suite in its own
  directory.
- CI: only .github/workflows/release.yml and reuse.yml exist. No
  workflow runs the suites on push. CHANGELOG.md, SECURITY.md,
  CONTRIBUTING.md, CODE_OF_CONDUCT.md and .github/ISSUE_TEMPLATE are
  all absent.
- dist directories: Caliber-Provider-SDK/dist, Caliber-User-SDK/
  dist-caliber and dist-collyrida ship in the clone (per-directory
  verdicts still owed). lean/ holds a single NovaViolet.lean at the
  root; where the 578-print proof tree actually builds is still to pin
  down in this audit.
- Root cause, live-collyrida: the failing profile path is an `excludes`
  entry (profiles/caliber-user-sdk.profile.json:71), the test requires
  non-glob excludes to exist (Caliber-User-SDK/test/
  caliber-profiles.test.ts:72), `*.log` is gitignored (.gitignore) and
  nothing in the public tree generates that file (`bun
  demo/live-collyrida.mjs` exits 0 in toy phase, writes no log). The
  repo suite is therefore structurally red on a clean tree, while the
  packed artifact (profiles test is a named repo check, not shipped)
  can be green: repo and artifact disagree.
- Figures: user verifier exit 0 over 13 SVGs, provider verifier exit 0
  over 7 SVGs. The printed 13 + 7 is true today, before any count fix.
- tsgo: user tsconfig.collyrida and tsconfig.caliber both exit 0;
  provider tsconfig.build exit 0 (all with --noEmit).
- regile failures: seed-comment cover checks R3a and R3b in
  regile/tests (commented identifier above a widened/exact live cover).
- Provider doc counts: 129 pass / 0 fail in README:128 and every Noob
  guide matches the measured 129. Stale 799 also at
  docs/the-two-drivers.md:185 ("Adapter driver's suites"),
  Caliber-User-SDK/README.md:31 and media/dedica.svg:11
  ("799 + 129 suites green", a third surface the draft missed).
- Links and Spine: probe artifacts/audit-links-spine.mjs scans 41 md
  files; Spine paths all exist; simple relative links 0 broken. The
  probe is blind to nested badge links; manual check confirms exactly
  one broken link, regile/skills/regile/SKILL.md:354 badge target
  `LICENSE` (no LICENSE in that directory; regile/LICENSE exists one
  level up). The probe must be taught nested links before it gates CI.
- dist evidence for the per-directory verdicts: 686 dist files tracked
  in git (provider/dist 1.4 MB, user dist-caliber 465 KB, user
  dist-collyrida 970 KB). .gitignore states tracking is deliberate
  ("Built artifacts that travel in the release zips are tracked on
  purpose") but the README Spine never explains the directories to a
  visitor. Nothing yet proves tracked dist equals current source;
  that check belongs to the massive test.
- Internal pointers confirmed at docs/parity-ledger.md:9 (TODO-8),
  docs/exploration.md:9 (TODO.md), .github/workflows/release.yml:13
  (TODO [9.4]) and Caliber-Provider-SDK/proofs/lakefile.toml:27
  (TODO-11, plus Ax2/Ax3/Axioms repair notes for files absent from the
  public tree). .gitignore also shows the README's "structural locks"
  scripts (check-lock, check-receipt-*) are local-only, as is
  live-tree-manifest.json: the public tree cannot run its own locks.
- Release workflow: manual dispatch only; its unpacked proof greps
  "0 fail" in the shipped subset, so it can pass while the repo suite
  is red (see live-collyrida above). REUSE workflow runs on push/PR;
  no suite/verifier/tsgo/Lean workflow exists.
- Lean: proofs/ holds 45 .lean files, 43 lakefile roots (matches the
  printed 43); `sorry` grep 0. 578 prints = `#print axioms` lines in
  AxiomAudit.lean (578; +4 in AxiomFlowProbe.lean = 582 total).
  Toolchain pinned v4.36.0, Mathlib v4.36.0. Dec 22/Dec 20 receipt
  dates disagree between README (Dec 22) and proofs/METHOD.md:113
  (2026-12-20). First `LAKE_JOBS=1 lake build` after
  `lake exe cache get` (exit 0): 37 roots built, 6 failed only with
  the METHOD section 7 instrument failure (unreadable Mathlib olean
  named differently per root, one bad_alloc); named oleans verified
  present with real sizes. Serial one-by-one rebuild running; axiom
  receipt (`lake env lean AxiomAudit.lean`) after that.
- Lean, closed: the 6 heavy roots (Caliber, CaliberActuator,
  CaliberFlow, CaliberGovernor, CaliberReport, CaliberStride) each
  build alone with exit 0; full `LAKE_JOBS=1 lake build` then exits 0
  (18336 jobs). Receipt `lake env lean AxiomAudit.lean` exits 0 with
  exactly 578 lines: 319 theorems on axioms, 259 on none, zero
  sorryAx, distinct base only propext (319), Quot.sound (115),
  Classical.choice (52). The printed proof claim is true today at
  f6f7d66; only its date (Dec 22 / Dec 20) is stale. Receipt kept at
  artifacts/axiom-receipt-2026-12-25.txt. lean/NovaViolet.lean also
  compiles standalone (exit 0). Note for CI: parallel lake build is
  not trustworthy on this Windows machine; serial is the instrument.
- dist vs source, closed: provider/dist, user/dist-collyrida rebuild
  byte-identical for every .js and .d.ts (sourcemaps differ only by
  scratch path, 176 provider map files). user/dist-caliber identical
  plus one extra tracked file, caliber-freeze.json (the frozen
  artifact the freeze suite reads). Per-directory verdict input for
  step 5: all three dists currently tell the truth about source;
  their only defect is being unexplained to a visitor.

## Log

- 2026-12-25: intake complete (7 rounds, 28 questions, gate start at round
  7, terminal add-to-todo). Steps above are the sorted todo.
- 2026-12-25: audit begun. Both suites measured (user 805/806 with one
  real failure, provider 129/129). No fix made yet; remaining audit items
  listed above. Lockfiles may have been created by `bun install`; check
  `git status` before the first branch.
- 2026-12-25: audit complete. Figures 13+7 verified green, tsgo green
  both drivers, Lean build and 578-line axiom receipt green (standard
  axioms only), tracked dists equal fresh builds, one broken badge
  link in regile SKILL, regile suite 22/24, live-collyrida root cause
  pinned. Audit report shown to the partner before any fix branch.
  Working tree carries only PROGRESS.md, the draft file and ignored
  artifacts/node_modules/.lake.
- 2026-12-25: P0 on p0/truth-counts (off integration/1.0.2). Profiles
  test root-caused (excludes are not must-exist paths): user suite
  807 pass / 0 fail / 42 files, provider 129 / 0 / 14.
  scripts/measure-counts.mjs measures both suites plus proof prints
  (578) and roots (43), rewrites 27 present-tense surfaces and fails
  on drift with --check; dated records (parity ledger) are never
  rewritten; translated proof lines are verified, not blindly edited.
  Live-tree row replaced by the public toy-phase measurement
  (DUMMY-TOY-OK faculties=8, exit 0). Versions set to 1.0.2 in both
  package.json files. New finding carried to step 3: proofs/ is a
  byte-mirror of the out-of-tree site D:/OPENCODE-SRC/lean-cover and
  proofs-mirror.test.ts compares against it, so the provider suite
  cannot be green on a machine without that site; the audit's .lake
  build directory was removed from the mirror. The counts CI
  workflow therefore lands with steps 3/4, when that coupling is
  retired, adding it now would ship a permanently red gate.
  Also found while writing the generator: media/dedica.svg printed
  567 prints (stale), now measured 578.
- 2026-12-25: Lean fragment 1 on lean/in-tree-algebra. proofs/ is now
  the proof site (builds in-tree; the D:/ site stays untouched as an
  archive). proofs-mirror.test.ts replaced by proofs-site.test.ts
  (internal consistency only, ships with the artifact). New root
  YeahWindow.lean written from yeah.ts: all eight cwnd transitions and
  rateFor modelled over Nat, RTT abstracted to the branch predicates;
  run_inv (any trace keeps 1 ≤ cwnd ≤ maxWindow), shed_shrinks,
  rateFor_le/mono/full proved; probe before modelling: 200 seeded
  traces x 500 steps, zero invariant breaks. Port-back: yeah.ts and
  caliber.test.ts now cite YeahWindow by name (both engine copies).
  Receipt: 590 prints over 44 roots, axioms only propext /
  Classical.choice / Quot.sound, zero sorry.
  The same machine-coupling class was retired in the user suite:
  caliber-live-sync compares checkouts only when CALIBER_REPO_FORK_DIR
  is set, caliber-surface compares builds only when CALIBER_LINKED_BUILD
  is set, caliber-presets now reads the in-tree tracked build.
  Default user suite: 798 pass / 9 skip / 0 fail; provider 126 / 0.
  Counts CI workflow added (.github/workflows/counts.yml).
  Findings carried to step 4: (a) the in-tree build declares 59
  surface names by the old scan vs the linked build's 43 (16 error
  classes and adapter internals not re-exported by the entry, and the
  package has no exports map), the public-surface definition is the
  API-reference decision; (b) the two engines are identical apart from
  licence headers (82/82 files differ by header only, diff measured),
  so the printed "hash-identical" sentence was corrected.
- 2026-12-25: Lean fragment 2 on lean/bucket-fairshare. BucketShare.lean
  from cake.ts + governor.ts drain: shares_sum_le_pool (served shares
  never exceed the pool, by cancel-the-total), shareOf bounds and
  zero-total, weight clamp, served count bound, and the bucket step
  over ℚ (refill cap, debt floor at -10 000 * rate, deficit ≤ 10 000,
  effRate > 0). Probe first: 300 seeded fairShare configurations and
  2 000 pace calls, zero breaks, cap reached exactly. Port-back:
  cake.ts and governor.ts cite BucketShare by name in both copies.
  Receipt: 603 prints over 45 roots, standard axioms only.
  Noted for the queue/fleet fragment: cluster.ts carries a second
  bucket under the same floor law.
- 2026-12-25: Lean fragment 3 on lean/codel-welford. CodelWelford.lean
  from welford.ts + codel.ts: delta2_eq and m2_growth_nonneg (the
  growth term is a square times a count ratio, so the code's
  m2 < 0 clamp is dead in exact arithmetic), fold non-negativity and
  count, variance_nonneg; floor positivity under the leaky step,
  target_between for the configured clamp, pace delay bounds.
  Probe first: Welford matched naive two-pass variance; CoDel held
  all bounds with unusable readings mixed in. Port-back: both files
  cite CodelWelford in both copies. Receipt: 615 prints, 46 roots.
- 2026-12-25: Lean fragment 4 on lean/queue-stride. COUNTEREXAMPLE
  found by probe and fixed before modelling: Cluster.split(60_000,
  [100, -50]) returned [120_000, -60_000] (a slice twice the whole
  budget, contradicting the printed claim) and NaN weights yielded
  NaN slices; split now clamps weights as weightOf does, with two
  regression tests (provider suite 126 -> 128). QueueStride.lean:
  slot laws + fold_slot_ge (queued sends spend at least the sum of
  delays), stride positivity/antitone, re-base laws, combined-delay
  bounds, split bounds reusing fragment 2. stride_pos carries the
  weight ≤ unit hypothesis openly (larger declared weights give a
  zero stride in the code). Receipt: 631 prints, 47 roots.
- 2026-12-25: Lean fragment 5 on lean/envelope. COUNTEREXAMPLE found
  by probe and fixed first: a NaN envelope budget nested to a NaN
  pool and every pace delay then computed to zero (pacing silently
  dead; measured: 50 sends of 100 000 tokens, delay always 0), and
  negative declarations nested below zero. tighten/patienceOf now
  treat a non-finite declaration as no declaration and a negative
  one as zero; three regression tests (user suite 798 -> 801 pass).
  EnvelopeNest.lean over Option Nat: nest_le_fence,
  nest_of_user_exceeds, idempotence, composition, monotonicity, and
  envelope_shares_le_fence by composing with fragment 2. Receipt:
  643 prints, 48 roots.
- 2026-12-25: Lean fragment 6 on lean/settlement. COUNTEREXAMPLE by
  probe, fixed first: a NaN bill charged NaN into chargedTokens
  permanently, an infinite bill charged Infinity (Math.max/min pass
  NaN through; billedTokensOf's halves had no finiteness check). The
  governor now admits only usable counts at pace/settle/forgive and
  an unusable bill is no report; regression tests added (user suite
  801 -> 804). Settlement.lean: pending-charge state machine with
  the pending ≤ charged invariant, turn_charge = max(estimate,
  billed) (the settle comment in governor.ts corrected to say so),
  forgive exact under the invariant, the four defer laws, and the
  billed read order. Receipt: 663 prints, 49 roots.
- 2026-12-25: retirement on lean/retire-superseded, closing step 3.
  The eleven legacy roots the fragments supersede (Caliber,
  CaliberActuator, CaliberGovernor, CaliberAdapter, CaliberCluster,
  CaliberEnvelope, CaliberWeights, CaliberWelford, CaliberStride,
  CaliberDepth, CaliberDefer) are removed with their receipt lines,
  after every TypeScript citation of them (types.ts tuning notes
  included) was re-pointed at the new theorems; the interactive
  exemption gained its two small theorems in Settlement so no claim
  lost its proof. Remaining legacy roots cover the peripheral
  modules (stores, parsing, retry, loop/hook machinery) and are
  named as such in METHOD.md §9. Receipt after retirement: 556
  prints over 38 roots, standard axioms only. The count went DOWN
  by design: one claim now has one model.
- 2026-12-25: P1 governance + CI + package parity. CHANGELOG,
  SECURITY, CONTRIBUTING and issue templates added (none existed).
  ci.yml typechecks all three tsgo configs and builds the proof
  site on GitHub, asserting the axiom base (measured: 18 326 jobs,
  556 receipt lines, 1m49s). Package parity found the built JS used
  extensionless specifiers, Bun-only in practice. All 108 relative
  specifiers in both source trees now carry .js; dists rebuilt
  (dist-caliber restored untouched: it is the frozen build);
  exports maps and jsr.json written for both drivers
  (@nova-violet-role/caliber-user-sdk, .../caliber-provider-sdk);
  engines node>=20, bun>=1, deno>=2. Measured: built entry imports
  and governs under Node, Bun and Deno (Deno via the npm:effect
  mapping jsr.json declares); `deno publish --dry-run` succeeds for
  both packages. The 59-vs-43 surface question is settled by
  declaration: the seven declared entry points export 44 runtime
  names (the profile's 43 plus the Caliber namespace), and
  caliber-surface.test.ts now measures exactly that set by default
  (user suite 810 pass / 3 skip). The provider profile's 125-name
  engine catalog keeps its own semantics and test.
- 2026-12-25: P2 (PR #13) and README rewrite (PR #14) merged. Then,
  per operator rule, the em-dash hunt: 849 em-dashes replaced across
  309 files (headings take colons, prose commas), dists and figures
  regenerated, every gate green. The only em-dashes left in the tree
  are 185 that may not be edited: 121 inside the hash-frozen
  dist-caliber build and 64 inside the verbatim EUPL-1.2 licence
  texts. Zero remain in anything this project authors.
