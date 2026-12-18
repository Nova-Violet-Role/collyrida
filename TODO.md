# Collyrida — the working list

Ordered. Each item names its lane in `ROADMAP.md` and closes on its own done-when.
Measured numbers come from the roadmap; nothing here is typed from memory.

Legend: `[ ]` open · `[~]` in progress · `[x]` done · `[!]` blocked

---

## Resume here — 2026-11-30 handover

**Take `[3.3]` next.** It is the first item that is neither done nor blocked on the
partner, and it is the one the money claim rests on. The instrument is fixed and
proved; the run has never happened. It needs `127.0.0.1:8317` listening —
measured down at handover.

**Everything else that closed on 2026-11-30:** `[6.1]`–`[6.3]` (both profiles as
data, both artifacts built and unpacked with their own suites green), `[10.1]`
(the receipt now covers 132 theorems), and three items that were not on this list
and are now done — twelve presets across three families, both profiles' declared
surfaces, and the provider's raw channel. They are recorded in `ROADMAP.md` under
*The user's three families, and the twelve presets*.

**Do not trust this list over the tree.** The two locks are the authority:

```bash
node scripts/check-lock.mjs TODO.lock.json
node scripts/check-lock.mjs ROADMAP.lock.json
```

Both must exit 0 before any work starts. If one fails, the tree moved and the list
is wrong — fix the list, not the tree.

**One rule that is not a lock and must not be broken:**
`opencode-dev/packages/llm/dist-caliber/` is never rebuilt. It carries the live
connection. Nothing on the filesystem refuses a write there; only
`dist-caliber/caliber-freeze.json` and its test catch it afterwards.

---

## 0. Before anything moves

- [x] **`[0.1]` Confirm the proof site still builds.**
      `cd D:\OPENCODE-SRC\lean-cover; $env.LAKE_JOBS="1"; lake build`
      Expect exit 0. Last recorded run: 18 272 jobs.
      If it fails naming a different `.olean` each run, that is the known
      parallel-read signature — rebuild serially, do not chase the module name.

- [ ] **`[0.2]` Take a baseline of the live lanes.**
      One governed turn through `cpa-gui` (collyrida) and one through
      `refuseless` (frozen caliber), same model if the gateways allow.
      Record: tokens charged per scope, the provider's reported bill, elapsed.
      Without this pair, no cost claim can be tested.

- [ ] **`[0.3]` Run the fork's own suites.**
      `cd D:\OPENCODE-SRC\opencode-dev\packages\llm`
      `bun test test/caliber*.test.ts`
      Record pass/fail counts. The repo copy carries 19 suites; the live tree is
      the one that runs.

---

## Lane 1 — Restore the provider SDK's body

The blocking defect: `Caliber-Provider-SDK/src/` is empty. The package cannot build,
cannot be imported, cannot be tested.

- [ ] **`[1.1]` Copy the eleven engine modules** from
      `opencode-dev/packages/llm/src/collyrida/` into
      `collyrida/Caliber-Provider-SDK/src/caliber/`:
      `types, yeah, codel, cake, governor, cluster, pool, report, metrics,
      service, index`.
      Exclude the fork-specific adapter wiring — that belongs to the fork.

- [ ] **`[1.2]` Reconcile `package.json` exports with reality.**
      Currently every target points into `./dist/src/caliber/` and
      `./dist/adapter/`, and `dist/` is empty. Either build into that shape or
      correct the map. Do not leave an export that resolves to nothing.

- [ ] **`[1.3]` Restore the test suites the README names:**
      `caliber.test.ts`, `adapter.test.ts`, `enforcement.test.ts`,
      `cluster.test.ts`, `report.test.ts`, `metrics.test.ts`.
      If a suite is not being restored, amend the README in the same commit.

- [ ] **`[1.4]` Restore or remove `demo/`:**
      `bench-head-to-head.mjs`, `dummy-caliber.mjs`,
      `caliber-exports-probe.mjs`.
      The exports probe is the one the README uses to prove the map works —
      it must exist and print `EXPORTS-OK`.

- [ ] **`[1.5]` Prove it from outside.**
      Build, then import only through the package name and the exports map.
      A probe that reads the map and assumes is not a probe.

- [ ] **`[1.6]` Fix the user SDK's broken suite.**
      `Caliber-User-SDK/test/caliber-executor.test.ts` imports `RequestExecutor`
      from `../src/route`, which exists nowhere in the fork tree or the live
      tree; `RequestExecutor` lives in the opencode package's
      `executor.ts`/`client.ts`. Either supply the dependency or move the test
      back to its own tree. The other nine suites import from `../src/caliber/`
      and are fine.

**Closes when:** `npm run build` produces a `dist/` whose every export target
exists; the exports probe prints `EXPORTS-OK`; `npm test` is green; and all ten
user-SDK suites resolve their imports.

---

## Lane 2 — Declare the axis

The two SDKs share the whole engine. What differs is the seam each attaches to
and which knobs each holds. `Governor` is a class inside the shared engine, not
a name for the provider side — that confusion is what drifted the last agent.

- [x] **`[2.1]` Rewrite the provider SDK's README** (`Caliber-Provider-SDK/`) to open
      as the provider SDK: a server library that bounds everything arriving
      through the provider. Its six config values are the window — state them as
      the window, not as settings. Keep every measured number and the `Measured
      caveats` section verbatim.

- [x] **`[2.2]` Rewrite the user SDK's README** (`Caliber-User-SDK/`) to open as the
      user SDK: a client library that paces the user's own outgoing requests.
      Delete `:8` — *"Nothing here is new policy. It is the wiring."* Replace it
      with what the user actually holds. Keep the loader contract, the eval
      table, and the "what is NOT verified" section.

- [x] **`[2.3]` Write `docs/the-two-drivers.md`** — the axis in one page: one
      shared engine, two seams, the fence and the wheel, why neither half sells
      alone. Include the seam/knob table so the distinction is stated once.

**Closes when:** neither README can be read as the whole product, neither
describes its own side as plumbing, and neither calls its side "the governor".

---

## Lane 3 — Settle the live lane's cost

Three separable causes. Do not merge them.

- [x] **`[3.1]` Stop the double charge.**
      `adapter/caliber-adapter.ts:366` charges the endpoint scope the request
      estimate; `:502` charges `MODEL_SCOPE` the same prompt half; `:458`/`:485`
      settle `MODEL_SCOPE` with the bill. Measured: 604 + 24 = 628 against a
      bill of 604.
      Decide in writing which scope owns the bill, then make the other stop
      counting the prompt half. Red first: a test asserting one governed turn
      charges exactly the provider's bill.

- [x] **`[3.2]` Add a tuning block with derived values.**
      No tuning block exists anywhere; both entries are `interactive` with
      `interactiveNeverPaced`, so the pacing path charges and never delays. Each
      value must come from a measurement or a proved bound:
      `sustainableTokensPerMin`, `burstAllowanceTokens`, `targetLatencyMs`,
      `codelSigmaMultiple`, `toolSizing`, `interactiveNeverPaced`.
      **CLOSED 2026-11-29.** The block is `TUNING_DERIVATION` in `types.ts`, one
      derivation per field (measured, proved or unmeasured), and
      `test/caliber-tuning.test.ts` refuses a field without one. The check found a
      real defect: `codelIntervalSamples` (32, the old sample-array size) was
      still passed as CoDel's `sigmaMultiple`, so production ran 32 sigmas while
      the CoDel test proved 3 — measured at governor 0 ms against a 3-sigma
      CoDel's 93 ms. The field is now `codelSigmaMultiple`, default 3, wired
      correctly and mirrored across all three trees; user 138/0, provider 98/0,
      live 77/0, both locks 0 failures.

- [~] **`[3.3]` Run the controlled cost comparison.**
      Same model, same endpoint, same prompt; one arm per adapter.
      This is the only way to test the 120–180% claim. Record the provider's
      reported bill for each arm, not a local counter.
      **IN PROGRESS 2026-11-29.** The instrument was measuring the wrong engine.
      `caliber-eval-adapters.mjs` — the comparison itself — bound `dist-caliber`,
      the frozen lane, which by definition can never show a fix: it carries no
      billing settlement, no envelope and no derived CoDel target, measured
      `current=false gaps=3` against the live `dist-collyrida`'s `current=true
      gaps=0`. The build is now named, checked before anything is measured, and
      refused by name when stale (`eval/caliber-eval-build.mjs`, 7 tests, and a
      guard that fires: `CALIBER_EVAL_BUILD=dist-caliber` refuses with all three
      gaps listed). A dead arm is now recorded instead of taking the whole run
      down. **The live arm is still blocked**: `127.0.0.1:8317` is not listening
      and no `cpa`/`cliproxyapi` is on PATH. Run when the proxy is up:
      `CALIBER_EVAL_KEY=<key> bun script/caliber-eval-adapters.mjs`.

- [ ] **`[3.4]` Measure the session-level saving — the claim the README leads
      with.** A single turn is measured: 240 000 tpm cost $0.0001148 against
      $0.0001364 unpaced, 16% cheaper (`eval/README.md:75-83`). What has never
      been run is a **whole session**: many turns, growing context, with and
      without shepherding. That run is what turns "cheaper per turn" into the
      number a user actually feels, and until it exists the README must not
      print a session-level multiplier.
      Record: total bill, turn count, refusals, retries, cached vs uncached
      input, output tokens.

- [ ] **`[3.5]` State the cause, or state that it is unknown.**
      Measured this session: the initial prompt is **not** in any of the 86
      source files or 15 built files. Do not carry that as fact.

**Closes when:** one governed turn reports one bill matching the provider's; a
tuning block exists with derived values; the cost comparison is adapter against
adapter rather than model against model.

---

## Lane 4 — Give the user the same surface the provider has

Not a restraint — a mirror. And the controller is not thin: it is the whole
engine, already live. `tin` cascades weight → share → rate → bucket → deficit →
pace → queue slot, and the window law runs per flow unprompted. Five of the six
distribution operations are already automatic. What is partial is the **voice**,
and one operation is missing outright: the user's own envelope.

- [x] **`[4.1]` Confirm or correct the mirror.** Full table in `ROADMAP.md`
      Lane 4. The only asymmetry is nesting: the provider's total bounds the sum,
      the user distributes inside it. Confirm or correct before writing code.

- [x] **`[4.2]` Build the user's own envelope** — budget, burst, patience. This
      is the one operation that does not exist, and the one that stops the user
      being a guest in the provider's arithmetic.

- [x] **`[4.3]` Make the five automatic operations declarable** where the default
      is not what the user wants: weight, route, split, defer, law.
      `StrideScheduler` (`cake.ts:39-61`, built and never called) and
      `TIN_MAX_DEPTH` (`types.ts:36-40`, declared and never read) are the two
      refinements already sitting in the tree — use them before inventing.

- [x] **`[4.4]` One fragment at a time**, Lean4-agile lights each.
      Smallest integer core first.

---

## Lane 4's continuation — twelve presets, four per family

A surface is not a controller. `[4.1]`–`[4.4]` gave the user every operation; they
still had to wire 41 exports by hand. This is what a user picks up instead.

- [x] **`[4.5]` Four presets per family, named for the axis.** Control (speed):
  `speed-immediate` / `speed-brisk` / `speed-steady` / `speed-patient`. Money
  (flow): `cost-major-low` / `cost-low` / `cost-mid` / `cost-normal`. Congestion
  (shape): `shape-tight` / `shape-narrow` / `shape-balanced` / `shape-full`.
  Every config and envelope key is validated against the real types read from the
  linked build, so a preset cannot name a field the engine does not have.
  Measured on the real `Governor`, each family moving only its own axis:
  control maxDelay `0 → 147 → 3000 → 10000 ms`; money spent
  `3 624 → 8 456 → 72 480 → 324 480`; congestion peakCwnd `2 → 4 → 8 → 16`
  with refusals `0 → 21`. Probe: `eval/caliber-presets-probe.mjs`.

- [x] **`[4.6]` Build the lever the congestion family was missing.** `YeahLaw`'s
  only parameter is `maxWindow`, `Governor` called `new YeahLaw()` with no
  argument, and `maxWindow` was not in `CaliberConfig` — so the family the money
  lives in could not be steered. Lean first: `rateForIn`, `rateForIn_le`,
  `rateForIn_antitone`, `rateForIn_max_window`, `rateForIn_zero_ceiling`; build
  exit 0 at 18 286 jobs; then ported into the config and the governor.
  `rateForIn_antitone` needs `0 < small` and says why — with a zero ceiling the
  theorem is false, because Lean's `Nat` division by zero is 0 and JavaScript's
  is not.

- [x] **`[4.7]` Declare both profiles' real surfaces.** The user profile named 4
  of 41 exports; it now names all 41, grouped by family, plus the three option
  interfaces. Writing it found `createCaliberProvider` and
  `createCaliberCompatibleProvider` — the two factories the loader calls, exported
  from the binding files rather than `index.d.ts`. The provider profile declares
  its own 45, which are the user's 41 plus four drop-in client bindings, validated
  against the provider's own build because the two layouts differ.

- [x] **`[4.8]` Declare the provider's raw channel.** Ten keys that reach the
  upstream SDK untouched — `apiKey`, `baseURL`, `headers`, `defaultHeaders`,
  `defaultQuery`, `organization`, `project`, `model`, `compatibility`, `fetch`.
  A stub factory proves each arrives with the caller's value; a control refuses a
  raw key that collides with a name Caliber consumes, because such a key is
  swallowed; and `fetch` is proved *composed* rather than passed through, since
  the caller's instrumentation must still run above the governor.

**Closes when:** the user has a named, documented surface, each control paired
with the fence that bounds it, and a proof or a measurement per pairing.

---

## Lane 5 — Welford: the measured target

The shaper family is **cake, codel, Welford**. Two are in the code; Welford is in
neither the code nor the documents. Zero hits across 247 package files, 177 repo
files, every Lean cover.

- [x] **`[5.1]` RED** — a failing test: a stream of RTT samples yields a variance
      matching a two-pass computation within a stated tolerance, and one huge
      outlier does not move the mean beyond a stated bound.

- [x] **`[5.2]` MODEL** — Welford's recurrence in Lean: `n`, `mean`, `m2`.
      `delta = x − mean`; `mean' = mean + delta/n'`; `m2' = m2 + delta·(x − mean')`.
      State `m2 ≥ 0` and `variance = m2/n`.

- [x] **`[5.3]` COUNTER** — hunt the naive sum-of-squares failure. Precision loss
      on large values is the whole reason Welford exists; show it as a theorem
      about the naive form rather than asserting it.

- [x] **`[5.4]` PROVE + PORT-BACK** — replace the CoDel sample array
      (`codel.ts:10`, 32 samples, `Math.min` on every observe) with the running
      statistics; derive `targetLatencyMs` from the measured spread instead of
      the typed 2000 ms; show the diff.

**Closes when:** the recurrence is proved, ported, the CoDel target is derived
rather than typed, and the suite proves the derived target on a clean link and a
noisy one.

---

## Lane 6 — Two profiles, as data

- [x] **`[6.1]` Write `profiles/caliber-user-sdk.profile.json` and
      `profiles/caliber-provider-sdk.profile.json`** — entry points, defaults,
      included files. Data, not code forks.
      **DONE 2026-11-29.** Each profile declares its driver, what that driver may
      do, the engine modules it carries, its build config and command, its output
      directory, its entry points, its includes and excludes, and the defaults it
      starts from. `Caliber-User-SDK/test/caliber-profiles.test.ts` (11 tests)
      holds the axis as data: both profiles name the **same 13 engine modules**,
      that list equals what the tree actually holds, every declared path exists,
      no driver claims a file under the other's directory, and the two build
      configs and output directories genuinely differ — a profile that described
      one artifact twice would fail. Proved it can fail by mutating the user
      profile with a bogus path and a `ghostModule`: three assertions fired on
      exactly those two additions, then the file was restored and verified
      identical by `cmp`. Both declared build commands were run: user `tsgo -p
      tsconfig.collyrida.json` exit 0, provider `tsgo -p tsconfig.build.json`
      exit 0.
      Running the provider build exposed a second stale build: its `dist` still
      passed `codelIntervalSamples` while the source had moved to
      `codelSigmaMultiple`, so a consumer of that build got the 32-sigma engine.
      Rebuilt, and `caliber-build-complete.test.ts` now checks the provider build
      too, not only the user's.

- [x] **`[6.2]` Decide the product names here, not earlier.**
      The directory names `Caliber-Provider-SDK` / `Caliber-User-SDK` are the agent's,
      inherited from the old mechanism axis. This is the lane where they become
      products.
      **DONE 2026-11-29.** The names are `caliber-user-sdk` and
      `caliber-provider-sdk`, declared in the profiles as `name` and `artifact`
      and already carried by each `package.json`. They name the **driver**, not a
      mechanism: neither says "governor", because `Governor` is a class inside the
      shared engine and calling a side by it re-imports the old axis. The
      directory names and the package names now agree.

- [x] **`[6.3]` Package both locally** and verify each zip unpacks to a tree
      whose tests pass. Record sha256 and byte counts after the write, never
      from the packer's exit alone.
      **DONE 2026-11-29.** `scripts/pack-profile.mjs` reads a profile and writes
      the artifact, so the split stays data rather than a second build script
      that can drift from the first. Measured after the write:
      `caliber-user-sdk.zip` **84 files, 551 556 bytes, sha256 ed01f1f6…a033e**;
      `caliber-provider-sdk.zip` **65 files, 140 747 bytes, sha256 bdc4b4a0…d59b41**.
      Each `.json` record sits beside its zip. Neither carries a `node_modules`,
      a `.lake`, or the excluded old era build.
      **Unpacked and run, which is the part that matters:** the first attempt
      gave the user artifact **143 pass / 19 fail** — every failure from a suite
      that reaches outside the driver. That is a real distinction, not a bug: a
      repo check holds for the repository and is false inside a shipped copy.
      The profiles now declare `ships` and `repoChecks` with a reason per check,
      the packer drops them by name and says so (`PACK-SCOPE dropped 4 …`), and
      the result is **user 137 pass / 0 fail across 18 files** and
      **provider 98 pass / 0 fail across 11 files**, run inside the unpacked
      trees. The repository still runs every suite: user 167 / 0 across 22,
      provider 107 / 0 across 12.

**Closes when:** both zips build from one tree by profile, each unpacks clean,
each carries byte counts and sha256. **CLOSED 2026-11-29.**

**One blocker cleared 2026-11-29.** The user tree could not build at all: its
`tsconfig.collyrida.json` declared `rootDir: "src/collyrida"` and included
`src/collyrida/**`, while the repository holds `src/caliber` — so
`build:collyrida` failed on a missing root before compiling anything, and the
shipped build in `dist-collyrida` was **11 modules against the source's 13**:
`welford.js` and `envelope.js` were absent, and with them the derived CoDel
target and the user's envelope. The config now names `src/caliber`, and
`types: ["node"]` was added — the same declaration the provider's
`tsconfig.build.json` already carried — because the engine reads `process.env`.
Measured after: `bunx tsgo -p tsconfig.collyrida.json` exit 0 with no
diagnostics, 13 modules in the build, `codelSigmaMultiple` and `nestEnvelope`
present in the built output. The rebuilt `.js` is **byte-identical to the live
testing room** (`opencode-dev/packages/llm/dist-collyrida`, all 17 files); only
source maps and three `.d.ts` differ, and those differ solely in `| undefined`
on optional parameters and one alias expansion, so the runtime a user meets is
the one measured there. Still standing from this lane: the repository has no
freeze-manifest writer, so its lock can only be copied from the live tree.

---

## Lane 7 — Measure both sides, draw both sides

- [ ] **`[7.1]` Re-render the user side's twelve figures as SVG.**
      `Caliber-User-SDK/eval/svg/` is empty; twelve PNG exist. Run
      `caliber-eval-render.mjs`, then `caliber-eval-verify.mjs`, and read both
      exit codes.

- [ ] **`[7.2]` Build the provider side's evaluation from nothing.**
      `Caliber-Provider-SDK/` has no `eval/` at all. It must measure the provider's
      questions: the fleet ceiling under N endpoints, `Cluster.split` across
      processes, the demote guard at its threshold, the window episode under a
      provider-set rate, what the window costs a fleet over a long run, and the
      report and scrape.

- [ ] **`[7.3]` Write the provider's render and verify scripts** in the same
      shape as the user side's: every coordinate against the canvas, no empty
      text, no two figures sharing a grammar, every figure embedding a number
      traceable to measurement JSON.

- [ ] **`[7.4]` Add the two-ledger figure to both sides** — what the governor
      charged against what the provider billed, over turns, before and after the
      accounting fix.

**Closes when:** every figure on both sides is SVG, generated from measurement
JSON by a printed command, and `caliber-eval-verify.mjs` exits clean on both.

---

## Lane 8 — The release

- [ ] **`[8.1]` Clone every Nova-Violet-Role README** with git and read them
      whole. Derive the shared document shape: headings, licence, citation
      style, neutrality posture, the "what is NOT verified" habit.

- [ ] **`[8.2]` Read the four `Symbiogen-Foundation*.md` files** and choose the
      number and description of this Symbiogen from the poem. Do not pick from
      filenames.

- [ ] **`[8.3]` Write the root `README.md`** carrying, in order: the two drivers
      as the axis; the measured SVG for both sides; the Midas Bank easter egg as
      the argument; the three citations; the Symbiose Fragment Dedica; the ko-fi
      link; both licences; the "what this is NOT verified to do" section.

- [ ] **`[8.4]` Write the citations:** Saimonokuma in the terms of *C: The Money
      of Soul and Possibility Control* — the Midas Bank, the provider shaping
      the form of the model inside its own SDK, the counterside reshaping that
      form for possibility, time and money; Nova and Violet as a Lean theorem
      that actually builds; one reserved citation.

- [ ] **`[8.5]` Write the Symbiose Fragment Dedica** — this release spends 5% of
      the Symbiose System, the part that lets model weights live in the fiber
      instead of inside a GPU.

- [ ] **`[8.6]` Add the ko-fi link: `https://ko-fi.com/saimonokuma`.**
      It is nowhere in the tree today. Use that exact address.

- [ ] **`[8.7]` Settle the licences.** `Caliber-Provider-SDK/README.md:578` reads
      *"Private distribution. No licence attached; all rights reserved by the
      author."* That and a public zip cannot both stand.
      - `LICENSE-AGPL-3.0` — the user side's default; it closes the network gap.
      - `LICENSE-EUPL-1.2` — the provider side's default; EU-compatible
        copyleft a provider can adopt.
      - `LICENSING.md` — the shared engine is dual-licensed
        **AGPL-3.0-or-later OR EUPL-1.2**; each artifact declares its own
        default.

**Closes when:** every figure regenerates from a printed command, every citation
is marked as framing over measured content, the ko-fi link is present and not
invented, and the licensing is stated once and contradicted nowhere.

---

## Lane 9 — The runner: two zips, two Releases

- [ ] **`[9.1]` Write `.github/workflows/release.yml`** — two zips from one tree
      by profile.

- [ ] **`[9.2]` Produce TWO SEPARATE GitHub Releases**, not one release with two
      files: `caliber-user-sdk` and `caliber-provider-sdk`, each with its own zip, its
      own README, its own licence default and its own figures.

- [ ] **`[9.3]` Prove the packaging locally first** — build both, unpack both,
      run each unpacked tree's tests, record sha256 and byte counts after the
      write.

- [ ] **`[9.4]` Enable on GitHub only on an explicit go in the moment.**
      No push, no workflow enablement, no repository creation without it.

**Closes when:** both artifacts build locally with hashes, both unpack to trees
whose tests pass, and the remote is untouched until the go.

---

## Lane 10 — Close the proof site's own gaps

- [x] **`[10.1]` Add `CaliberFlow` to `AxiomAudit.lean`.** It imports eight
      modules and audits 35 theorems; `CaliberFlow.lean` is a build root with no
      receipt. Extend to `spacing_needs_both` and its neighbours.
      **DONE 2026-11-29.** The gap was wider than this item knew: counting only
      the `Caliber*` files hid two more roots with no receipt — `Precedence`
      (13 theorems) and `Expander` (7), including `remaining_ge`, the safety
      property that a model is never told it has less room than it has. The
      receipt now covers **116 theorems across 16 namespaces**: 54 `[propext]`,
      23 `[propext, Quot.sound]`, 18 `[propext, Classical.choice, Quot.sound]`,
      21 `decide`-closed with no axioms, zero `sorryAx`, zero errors;
      `lake build` exit 0 at 18 286 jobs. The lock's own check could not catch
      this — it looks for the substring `depends on axioms: [propext`, which
      passes when a whole module is missing — so
      `scripts/check-receipt-coverage.mjs` now compares the `Cover` roots in
      `lakefile.toml` against the imports in `AxiomAudit.lean` and is wired into
      `ROADMAP.lock.json`. Its control fails on a fixture: `UNCOVERED
      CaliberFlow`, `ORPHAN NotARoot`.
      The mirror had silently drifted too, and nothing checked it: the roadmap
      called `proofs/` "hash-verified" while no test compared it.
      `CaliberGovernor.lean` was missing `@[expose]` on `share` — the Lean 4.36
      fix from the brief — and `AxiomAudit.lean` still imported eight modules.
      `test/proofs-mirror.test.ts` now compares every mirrored file byte for
      byte against the site, forbids a `.lake` in the mirror, and refuses a
      mirror whose audit imports a module it does not carry (9 tests, control
      included). Two consequences found while doing it: the mirror was rooted
      and audited for `Precedence` without carrying it, so `Precedence.lean` and
      `Expander.lean` were added and the mirror lakefile roots corrected; and
      the editor's language server had built a **second Mathlib** into
      `proofs/.lake`, which the lock's own absent-path claim and the new test
      both refused — removed.

- [!] **`[10.2]` Decide `Axioms.lean` (8 errors of its own) and `Ax2`/`Ax3`.**
      They are deliberately not build roots. Either fix them or record why they
      stay broken. Do not delete them to make a build pass.
      **BLOCKED ON THE PARTNER, with the evidence ready.** Measured 2026-11-30:
      `Axioms.lean` fails with exactly the eight errors this item names (seven
      `n` where `end` belongs, one `floor_lt` cast mismatch, one unsolved goal),
      and all 34 declarations across the three files are carried by
      `Caliber.lean` and `Precedence.lean` — zero unique, and `Ax2`/`Ax3` use
      `native_decide` where `Precedence.lean` uses `decide`. They were moved out
      of the tree once during this session and put back within the hour:
      `D:\OPENCODE-SRC\lean-cover` is **not under git**, so moving anything there
      has no undo, and that is not mine to decide. The evidence stands as a
      proposal.

- [!] **`[10.3]` Remove the three `.bak-20261127-*` files** or record why they
      stay: `Caliber.lean.bak`, `Axioms.lean.bak`, `lakefile.toml.bak`.
      **RECORDED, and they stay.** They are the only historical copies of
      `Caliber.lean` and `lakefile.toml` that exist anywhere — the proof site has
      no version control, so removing them destroys the record rather than
      tidying it.

**Closes when:** the axiom receipt covers every cover file, and no known-broken
file sits in the tree without a recorded reason.

---

## Standing rules while working this list

- **Dummies before typecheck.** The `.mjs` dummies run the implementation
  directly with no build step and answer what a typecheck cannot — does it run
  at all. Order: `.mjs` dummy → typecheck → suites → the Lean cycle's DUMMY
  light. That is why `demo/` and `eval/` carry `.mjs`, not `.ts`.
- **One fragment per cycle.** Lean4-agile lights, in order. A proof without a
  port-back is not progress.
- **The live lane is protected.** `refuseless` runs the frozen `dist-caliber`
  build and must not move while a session runs through it. Work lands on
  `dist-collyrida` and is tried through `cpa-gui`.
- **The proof site is `D:\OPENCODE-SRC\lean-cover`**. `Caliber-Provider-SDK/proofs/`
  is a mirror, never a build site.
- **`lean-cover` is not under git — read, build and prove there, never move,
  delete or rename.** It is the live Lean working area, so there is no undo. A
  file you believe should not exist is a proposal to the partner, never an
  action. This cost the most time of any rule in this session: six files were
  moved out and had to be put back within the hour.
- **A Lean read failure that moves is not a missing module.** `failed to read
  file '…olean.private'`, naming a different module each run, while
  `lake build` exits 0 over the same artifacts, means the editor's language
  servers hold the handles — measured: twelve `lean.exe` processes, the named
  file present at 1.4 MB. It is an instrument failure, not an unclean proof, and
  the two must never be reported as one.
- **Measure with `glob '**/*'`, not `ls`.** `ls` returned empty on three
  directories that were fully populated this session.
- **`str replace` silently no-ops on some edits; the `edit` tool does not.**
  Measured twice on the same profile line. Prefer `edit` for anything that
  matters, and verify the write rather than trusting the command.
- **UTF-8, LF, no BOM, no control bytes.** Verify after every write.
- **Nothing is pushed and nothing is enabled on GitHub** without an explicit go
  in the moment.

---

## The lock on this list

`TODO.lock.json` states what this list claims about the tree, and
`scripts/check-lock.mjs` checks every claim:

```bash
node scripts/check-lock.mjs TODO.lock.json
```

It checks three kinds of claim: **paths** that must exist (and paths that must
not), **counts** that must match what is counted now (suites per side, engine
modules, figures as PNG and as SVG, proof files), and **commands** whose output
must contain a known string (the exports probe printing `EXPORTS-OK`, both
suites green, the live tree's sync and freeze controls).

Exit 0 means every claim still holds. Exit 1 names each one that does not.

**When a lane changes the tree, the lock fails and this list is corrected** —
instead of the list quietly drifting from what is there. That is the whole
point of the lock: a working list that lies about the tree is worse than no
list, because it sends the next session after work that is already done.

The plan's own lock is `ROADMAP.lock.json`, checked the same way, and it also
carries the standing guarantees — the proof site builds, the axiom receipt is
clean — because those are true of the *project* and not only of the list.

**The checker can fail.** Before trusting a green result, flip one claim on a
copy and watch it fail on that claim alone:

```bash
node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync("TODO.lock.json","utf8"));j.root=process.cwd();j.paths["Caliber-User-SDK"]=false;fs.writeFileSync("TODO.lock.broken.json",JSON.stringify(j,null,2))'
node scripts/check-lock.mjs TODO.lock.broken.json   # expect: FAIL path Caliber-User-SDK
```

A copy may name its own root, so a broken copy can be pointed at the real
tree and still fail on exactly the claim that was broken.
