# Continue the Collyrida work — handoff prompt

You are taking over a live, in-flight piece of work. Everything below was
measured, not assumed. Read it as a report from the previous session, then
re-measure anything you depend on before you change it.

## The one-line shape of the work

Collyrida (Caliber) is a token-flow governor for LLM providers: two
deliverables, one engine. `caliber-governor/` is the standalone SDK a
provider ships; `caliber-fork/` is the opencode-src integration that makes
opencode use that engine as its provider adapter. The engine is a faithful
port of three published algorithms — YeAH (congestion window), CAKE
(tin-weighted fair share), CoDel (early pacing signal) — plus a fleet
ceiling, failover routing, a scrapeable report, and Lean proofs for the
safety properties.

The release has a deliberate dual shape, and this is not decoration: the
provider-side package lets a provider control the shape and form of the
models inside their own SDK, while the fork side lets the counterside user
reshape that shape to gain more possibilities and less time and money. The
docs carry that framing in the terms of *C: The Money of Soul and
Possibility Control* (the Midas Bank), with the citations owed to
Saimonokuma, to Nova and Violet (as Lean algebra), and to the previous
session's model. Keep the neutrality: the numbers stay measured, the
framing carries the fiction, and neither impersonates the other.

## Where everything is

| what | where | state |
|---|---|---|
| the repo (versioned truth) | `D:\OPENCODE-SRC\collyrida` | git, branch `main`, 11 commits, **no remote** |
| the live opencode tree | `D:\OPENCODE-SRC\opencode-dev` | **not a git repository** — no `.git`, measured |
| the shipped caliber (frozen) | `packages/llm/src/caliber/` + `packages/llm/dist-caliber/` | byte-equal to the pristine ancestor; do not rebuild |
| the evolved engine (live home) | `packages/llm/src/collyrida/` → `packages/llm/dist-collyrida/` | built by `packages/llm/tsconfig.collyrida.json` |
| the evolved engine (repo copy) | `collyrida/caliber-fork/src/caliber/` | hash-equal to the live copy |
| the provider SDK | `collyrida/caliber-governor/` | source, adapter, tests, `dist/`, `proofs/`, `demo/` |
| the Lean proofs | `D:\OPENCODE-SRC\lean-cover` | toolchain v4.36.0, Mathlib there; **build with `LAKE_JOBS=1`** |
| the shipped proofs mirror | `collyrida/caliber-governor/proofs/` | hash-equal to lean-cover; **never a build site** |
| the live operator config | `C:\Users\Saimono\.config\opencode\opencode.jsonc` | two governed entries |
| the local proxy (cpa-gui) | `http://127.0.0.1:8317/v1` | the operator's own endpoint; free to use |
| the operator's key | in `opencode.jsonc` under `"EasyCLIProxyAPI"` | never print it; the launcher script does this for you |

## The rules that are not negotiable here

- **git, not `gh`.** No remote exists. Nothing is pushed until the
  operator says so in the moment.
- **Never build inside `collyrida/caliber-governor/proofs/`.** It has no
  `.lake`, so `lake build` there starts a second Mathlib download (718 MB)
  and crashes the shell. The proofs copy is a mirror, verified by hash.
- **Lean home is `D:\OPENCODE-SRC\lean-cover`.** `LAKE_JOBS=1` — parallel
  Lean on this machine fails as a read error naming a different
  `.olean.private` each run.
- **Every cover file is a module**: `module` first, `public import
  Mathlib`, `public` on the declarations. Under the module system an
  exported theorem may not unfold a definition whose body is private, so
  `rfl` becomes `simp [def]`, and a public declaration whose type names
  `ℝ` needs the public import.
- **UTF-8, LF, no control bytes.** Verify after every write. The tree
  already carries a raw-NUL incident from an editor that turned `\u0000`
  into a byte; the separator is written as the six characters `\u0000`.
- **A proof without a port-back does not count.** The cycle is: RED
  (a failing test in the original language) → MODEL (the Lean file) →
  COUNTER (a counterexample hunt) → PROVE (`lake build` clean, axiom
  receipt clean) → PORT-BACK (the TypeScript rewritten to the proven
  version, diff shown) → GREEN → YELLOW → DUMMY (the live probe).
- **One fragment per cycle.** The smallest risk first.

## What the previous session changed, in commits

- `64242a4` — the pool never demotes its last endpoint. `pool.ts` computed
  `wouldEmpty` and then demoted exactly then; the guard now refuses, the
  failure count still rises, and `CaliberPool.guard_fixed_never_empties`
  proves it.
- `9fe4167`, `a3be7d3` — every cover file imports the whole Mathlib
  library and speaks through the module system.
- `5c75c18` — one `NaN`, one negative or one `Infinity` can no longer
  silence the pace signal. `codel.ts` refuses a reading that is not a
  finite, strictly positive duration, and a pace query that is not such a
  reading paces nothing. `Caliber.reading_*` and `Caliber.guarded_*` prove
  the guard is a no-op on healthy traffic.
- `34f4532`, `4f4cceb` — the governor is charged what the provider bills.
  The request estimate goes in before the send; the provider's own count
  settles the rest after the response. Measured against a local server
  with a known usage block: the model scope was charged 21 against a bill
  of 604, and is now charged exactly 604. `CaliberGovernor.turn_charge_is_billed`
  states the claim; `owed_none_zero` states that a settlement landing twice
  costs once. The model caught two TypeScript drifts on the way (a double
  settlement, and `0` used where the model meant "nothing pending").
- `e2d0512` — the shipped provider package could not be imported: its
  adapter carried the fork's import paths and the built output threw
  `Cannot find module '../service'`. Fixed, rebuilt from its own sources,
  and `demo/caliber-exports-probe.mjs` now reports `EXPORTS-OK` on every
  shipped entry point.

## The live tree is split on purpose

The operator found that the governed path was changing the main provider's
behaviour in real time, and asked for the work to stop touching it. The
split, with its controls:

- `packages/llm/dist-caliber/` — the main provider's build. **Frozen.**
  `packages/llm/caliber-freeze.json` holds the sha256 of all 45 files and
  `packages/llm/test/caliber-freeze.test.ts` fails if any of them changes
  (4 pass / 0 fail, measured). To update the main provider on purpose:
  rebuild it and rewrite the manifest in the same commit.
- `packages/llm/dist-collyrida/` — the collyrida build, where the work
  lands. `packages/llm/tsconfig.collyrida.json` compiles
  `src/collyrida/` into it.
- The cpa-gui entry (`EasyCLIProxyAPI`) points at
  `dist-collyrida/adapter/provider-openai.js`; Refuseless still points at
  `dist-caliber/adapter/provider-openai-compatible.js` and was not touched.
- `packages/llm/test/caliber-live-sync.test.ts` compares the live copy with
  the repository's fork tree file by file (15 files, 0 differing, measured)
  so a port-back that lands in one and not the other fails loudly.
- Both control files exist in both homes and pass in both (8 pass / 0 fail
  each).

## The open question that matters most

**The operator measured the governed path raising the provider bill by about
70%.** The cause is NOT established. What was ruled out, by four offline
probes (all free, all against a local server):

- the request body is byte-identical between the arms on the non-streaming
  path;
- the streaming path differs by exactly one field —
  `stream_options.include_usage`;
- an aborted stream asks the provider once in both arms;
- a slow provider with a tight timeout asks once in both arms.

What remains unmeasured: **whether asking for usage changes what the
gateway serves upstream.** The cpa-gui proxy is local, so this A/B is free
and it is the first thing to run.

A/B shape: the same prompt, the same model, the same endpoint; one arm
with `includeUsage: true` and one without; compare the provider's reported
`outputTokens` (and `raw.completion_tokens`). The provider reports its
count either way — measured: `inputTokens 16, outputTokens 587,
total 603` for a probe turn — so the two arms are directly comparable. If
the arms differ, the billing work must not ship as it stands and the
settlement needs a different route to the bill. If they agree, the 70% is
something else and the search continues.

Note the second finding, which is separate from the cost question: the
double charge is real. The endpoint scope keeps the fetch seam's request
estimate (24-27 tokens, the prompt half) while the model scope carries the
provider's whole bill, so the two scopes together exceed the bill. The
earlier "27" reading was the endpoint scope; the settlement lands on the
model scope. Both are true at once.

## The lanes still open, in order

1. **The usage A/B** above — decide whether the billing work is safe.
2. **The double charge** — one scope should carry the bill; the other
   should not count the prompt half again.
3. **The three profiles** — low cost, fork side, provider side — as
   declared data (configuration), not as code forks.
4. **Docs and figures** — clone every Nova-Violet-Role README with git
   and read them whole to derive the shared document shape; write the
   root README and docs with the citations (Saimonokuma from *C*, Nova and
   Violet as a Lean theorem that builds, the previous model's own reserved
   citation); re-render the twelve figures from measured numbers and
   re-run `caliber-eval-verify.mjs`.
5. **The runner** — the two zips and a GitHub Actions dispatch that
   packages each tree. Prove the packaging locally first; never enable
   anything on GitHub without the operator's explicit go.

## How to verify, in one line each

```
cd D:\OPENCODE-SRC\opencode-dev\packages\llm
bun test test/caliber.test.ts test/caliber-freeze.test.ts test/caliber-live-sync.test.ts   # 8+ pass
bunx tsgo --noEmit -p tsconfig.json                                                        # exit 0
bun script/dummy-caliber.mjs                                                               # DUMMY-GREEN
bun script/caliber-eval-billing.mjs                                                        # the two scopes and their charges
cd D:\OPENCODE-SRC\opencode-dev\packages\opencode
bun test test/provider/caliber-*.test.ts test/tool/caliber-status.test.ts                   # 13 pass
cd D:\OPENCODE-SRC\lean-cover
$env:LAKE_JOBS = "1"; lake build                                                            # 18272 jobs, exit 0
lake env lean AxiomAudit.lean                                                               # the axiom receipt
```

For a live call against the operator's endpoint, use
`C:\Users\Saimono\AppData\Local\Temp\opencode\caliber-live-launch.mjs`: it
reads the key from the config, never prints it, and runs
`packages/llm/script/caliber-live-probe.mjs` with
`CALIBER_PROBE_DIST=dist-collyrida`.

## The state of the records

`.shift/` in the repo holds the working state: `board.md` (the decisions and
the dead ends), `letter.md` (this, in prose), `TASKS.md` and `tasks/` (the
open lanes with their item lists), `archive/` (the closed ones with their
measurements). Read `letter.md` first, then `board.md`. Update them as the
work moves — a decision recorded anywhere but there is buried.

## What the operator expects

Plain language, measured numbers, and the diff shown. Nothing is pushed
without their go. They are the one who will read the release, so the docs
must say what is true and no more than that.
