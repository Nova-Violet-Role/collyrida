# Collyrida — the roadmap

Written after the work drifted and was stopped, then re-derived from the tree on
disk. Every number here was measured this session; every claim that was not is
marked **open**. A lane closes only on its own done-when.

---

## Where the work stands — 2026-11-30

**Lanes 1, 2, 4, 5 and 6 are closed.** Lane 3 is closed through item 3.2 and open
from 3.3. Lane 10 is closed through item 10.1 and open from 10.2. Lanes 7, 8 and 9
have not started. Every closed lane carries a `CLOSED` paragraph under its own
*Done when*, saying what closed it and what it still owes.

**Also closed outside the lanes, by the partner's direction:** the tuning block's
twelve presets and both profiles' declared surfaces (see *The user's three
families* below). Those were not lanes on this page; they are recorded here
because a reader of this document must not have to discover them in the tree.

**Resume at Lane 3, item 3.3** — the controlled cost comparison, adapter against
adapter on one model. It is the first item on the working list that is neither
done nor blocked on the partner, and it is the one the money claim rests on: the
instrument is fixed and proved, the run itself has never happened. It needs
`127.0.0.1:8317` listening; measured down at handover.

**The numbers below are a snapshot of an earlier tree.** The two locks —
`ROADMAP.lock.json` and `TODO.lock.json`, checked by `scripts/check-lock.mjs` —
are what keep this document honest: when a lane changes the tree the lock fails,
and the document is corrected rather than quietly drifting. Run both before
trusting anything in this file:

```bash
node scripts/check-lock.mjs ROADMAP.lock.json
node scripts/check-lock.mjs TODO.lock.json
```

Measured at handover, 2026-11-30:

```
user SDK     206 pass / 0 fail   25 suites
provider     128 pass / 0 fail   14 suites
live tree     77 pass / 0 fail   11 suites
lake build    exit 0             receipt 137 theorems, zero sorry, zero custom axioms
both locks    0 failures
artifact      user 137 pass / 0 fail across 18 files, run inside the unpacked zip
artifact      provider 98 pass / 0 fail across 11 files, run inside the unpacked zip
```

**One rule that cost this session the most time.** `D:\OPENCODE-SRC\lean-cover` is
not under git — it is the live Lean working area, so there is no undo. Read it,
build it, prove in it; never move, delete or rename anything in it on your own
judgement. A file you believe should not exist is a proposal to the partner, never
an action.

**Two rules that cost this session time and must not be re-learned.** The engine
source lives in `Caliber-User-SDK/src/caliber/` and must stay **byte-identical**
across `Caliber-Provider-SDK/src/caliber/` and
`opencode-dev/packages/llm/src/collyrida/`; the sync control fails if it does not.
And `opencode-dev/packages/llm/dist-caliber/` is **never rebuilt** — it carries
the connection this work runs on. There is no filesystem lock on it; only the
freeze manifest and its test stand between a rebuild and a dropped connection.


---

## What collyrida is

Collyrida is one SDK with two drivers.

- **The Adapter driver** — what a user holds, from inside the CLI. Complete
  control over how their own token flow is steered.
- **The Provider driver** — the same SDK, driven from the provider's end. It
  sets the window the user steers inside: the bounds, the maximum, the minimum.

Same engine, same numbers, same proofs. What differs is who holds the wheel.

`collyrida` is the name of the repo. It drives both.

### How the two SDKs actually differ

This distinction has drifted before, so it is stated in code terms.

**The engine is shared. Both SDKs contain all of it, and that includes every
algorithm.** Eleven modules, one set of proofs. Neither side owns a private
half.

**The complete inventory, measured from the source — both sides carry all of
it:**

| mechanism | file | what it does |
| --- | --- | --- |
| **YeAH** | `yeah.ts:52-208` | the main congestion law; four modes: slow-start, yeah, competing, recovery |
| **Slow start** | `yeah.ts:96-121` | doubles on a free sample, halves on first competition |
| **Vegas** | `yeah.ts:178-184` | on loss, clamp the window to the measured backlog between `cwnd/2` and `cwnd` — react to the queue, not the drop |
| **Reno** | `yeah.ts:178` | `renoCount > RHO(16)` → full halve; AIMD, gated by a counter literally named `renoCount` |
| **STCP** (Scalable TCP) | `yeah.ts:125-133` | additive increase +1 every `min(cwnd, 8)` samples on the fast path |
| **Leaky-bucket RTT floor** | `yeah.ts:88` | true-min floor drifting ×1.02 to re-learn |
| **EWMA RTT** | `yeah.ts:89` | α = 0.125 |
| **Backlog estimate** | `yeah.ts:92-93` | `q = delay·(cwnd/rtt)`, `qThreshold = cwnd·0.5` |
| **Precautionary shed** | `yeah.ts:149` | sheds before any loss occurs |
| **CAKE fair share** | `cake.ts:19-31` | splits rate and burst by tin weight 100/50/12 |
| **SFQ stride scheduler** | `cake.ts:39-61` | pass values and virtual time; smallest pass served next |
| **CoDel** | `codel.ts:9-49` | minimum-sojourn pacing with the ingest guard |
| **Welford** | `welford.ts` | running mean **and variance** in O(1); present since 2026-11-29 |
| **Token bucket + debt floor** | `governor.ts:144-163` | the backpressure, floored at what the cap can repay |
| **FlowQueue** | `adapter/caliber-adapter.ts` | claims a departure slot before sleeping, so pacing becomes spacing |
| **Cluster root bucket** | `cluster.ts` | one ceiling over many endpoints |
| **Static split** | `cluster.ts` | coordination-free slices for many processes |
| **EndpointPool** | `pool.ts` | failover routing with the demote guard |
| **Report + metrics** | `report.ts`, `metrics.ts` | the view and the scrape |

**`governor.ts:1-3` imports all three laws into one class** — `CoDel`, `fairShare`
and `YeahLaw`. That class is the engine. Both SDKs use it.

### The third shaper: Welford — present since 2026-11-29

The shaper family is **cake, codel, Welford**. All three are now in the code.

**CLOSED 2026-11-29.** When this section was written, Welford was absent — zero
hits across 247 files in the llm package, 177 in the repo, and every Lean cover.
It is now `welford.ts`, proved in `lean-cover/CaliberWelford.lean` and ported. The
sequence is the reference's, exactly: `n++; delta = x − mean; mean += delta / n;
delta2 = x − mean; m2 += delta·delta2`, with the **sample** deviation
`sqrt(m2 / (n − 1))` reported only once `n >= 2`.

What the engine tracked before that day:

- `codel.ts` kept a `samples: number[]` capped at 32 and recomputed
  `Math.min(...this.samples)` on **every** observe — O(n) memory and O(n) time
  for a statistic that needs only a minimum.
- `yeah.ts:89` smooths the RTT base with EWMA at α = 0.125 — the **mean only**.

So the engine knew the RTT mean and the RTT minimum. It did **not** know the
**variance or the jitter** — and variance is what distinguishes a real queue
building from one noisy sample.

**The consequence this section predicted, and what happened to it:**
`targetLatencyMs` was the only number in the whole engine typed by hand — a fixed
2000 ms for every provider. It is now derived: three sigmas of the measured
spread, floored at 50 ms, capped by the configured value. A clean link derives
50 ms; a noisy one derives wider. Measured in `test/caliber-codel-target.test.ts`.

**One thing this section got wrong, recorded rather than smoothed:** it said the
CoDel array could be replaced outright. Welford computes no minimum, so the array
went but the baseline could not — it became a leaky true-minimum, the pattern
`yeah.ts:88` already used. A model that is honest about its own limit is worth
more than one that reads clean.

**So the algorithms are NOT divided between the sides.** There is no
"congestion side" and no "shaping side". A user's adapter runs YeAH *and* CAKE
*and* CoDel. A provider's SDK runs the same YeAH, the same CAKE, the same CoDel.

**What differs is the seam the engine attaches to, and which knobs each side may
turn.**

| | the user SDK (Adapter) | the provider SDK |
| --- | --- | --- |
| where it runs | the user's process, inside their CLI | the provider's process, on their server |
| what it attaches to | an AI SDK provider factory, through `adapter/` — `caliberFetch`, `withCaliber`, `governedModel` | the provider's own request path, through `Governor` and `Cluster` called directly |
| its entry points | `createCaliberProvider`, `createCaliberCompatibleProvider` — the loader finds an export starting with `create` and calls it synchronously | `Cluster`, `Governor`, `EndpointPool`, `snapshot`, `renderPrometheus` |
| its knobs | `tin` (interactive / bulk / probe) and `flow` (identity), plus its own envelope | the **seven** config values — `sustainableTokensPerMin`, `burstAllowanceTokens`, `targetLatencyMs`, `codelSigmaMultiple`, `maxWindow`, `toolSizing`, `interactiveNeverPaced` — **and a raw channel**: every unrecognised option is forwarded to the upstream SDK untouched, so a provider configures the model itself (`apiKey`, `baseURL`, `headers`, `defaultQuery`, `organization`, `project`, `model`, `compatibility`). Corrected 2026-11-30: this row said six values and omitted the raw channel, which is the larger half of what a provider actually steers. |
| what it decides | where inside the window to move | where the window's edges are |
| what it ships | the engine plus the adapter seam | the engine as the product, with the adapter bindings included so a provider can also offer a drop-in client |

**In one line:** the user SDK is a *client* library that paces the user's own
outgoing requests. The provider SDK is a *server* library that bounds everything
arriving through the provider.

### The user's three families, and the twelve presets — 2026-11-30

The user's controller exports **41 names**. They are not 41 knobs. They divide
into three families and one layer of plumbing a preset never names:

| family | instruments | what a preset turns |
| --- | --- | --- |
| **control** (speed) | `CoDel`, `Welford`, `FlowQueue`, `observeStream` | `patienceMs`, `deferWhenCapped`, `interactiveNeverPaced`, `targetLatencyMs`, `codelSigmaMultiple` |
| **money** (flow) | `fairShare`, `shareOf`, `weightOf`, `depthOf`, `servedFlows`, `StrideScheduler`, `TIN_WEIGHT`, `TIN_MAX_DEPTH` | `budgetTokensPerMin`, `burstAllowanceTokens`, `sustainableTokensPerMin`, `weights` |
| **congestion** (shape) | `YeahLaw`, `YEAH` | `maxWindow` |

Plumbing — `Governor`, `Cluster`, `EndpointPool`, `snapshot`, `renderPrometheus`,
`Service` and its layers, the `create*`/`withCaliber`/`governedModel*`/`caliberFetch`
seam, `nestEnvelope`, `patienceOf`, the four wire constants, and the data block —
is what a preset never names and what a reader of the profile can ignore.

**Four presets per family**, named for the axis so the family is visible:
`speed-immediate` / `speed-brisk` / `speed-steady` / `speed-patient`,
`cost-major-low` / `cost-low` / `cost-mid` / `cost-normal`,
`shape-tight` / `shape-narrow` / `shape-balanced` / `shape-full`.

**Measured on the real engine, each family moving only its own axis** —
`eval/caliber-presets-probe.mjs`, 120 turns at the measured 604-token turn:

```
control      maxDelay   0 → 147 → 3000 → 10000 ms
money        spent   3624 → 8456 → 72480 → 324480 tokens
congestion   peakCwnd   2 → 4 → 8 → 16, refusals 0 → 21
```

**The lever that did not exist.** `YeahLaw`'s only parameter is `maxWindow`,
`Governor` called `new YeahLaw()` with no argument, and `maxWindow` was not in
`CaliberConfig` — so the congestion family, the one the money actually lives in,
could not be steered at all while the other two could. Generalising the ceiling
was a Lean cycle first: `rateForIn`, `rateForIn_le` (a window at or below the
ceiling never asks for more than the whole share, whatever the ceiling is),
`rateForIn_antitone` (a narrower ceiling never offers a larger rate) and
`rateForIn_max_window` (at 16 the parameterised form is the original). Only then
did `maxWindow` join the config and `Governor` pass it to the law.

**Two corrections the probe made, kept rather than smoothed.** The first version
measured total delay and found the ladder inverted — tier 1 waited less than tier
3 — because `deferWhenCapped` *drops* a send, which delays nothing and costs
nothing. Cost is tokens that leave, not milliseconds waited. The second and
larger: that probe measured the shaping axis at all. The money is on congestion —
a refusal, a retry, and the whole context re-sent — so the probe was rebuilt
against a provider that refuses past a ceiling, and only there does the 4.5×
appear: **72 480 tokens for `cost-mid` against 324 480 for the baseline**, because
the paced arm is never refused and the baseline is refused 21 times.

**The tiers are honest about their kind of saving.** Tiers 1 and 2 spend less by
sending less work. Only tier 3 does the same work and pays less for it, and that
is the claim the presets rest on.

**Both profiles declare their real surface** — the user's 41 exports and the
provider's 45 (its 41 plus four drop-in client bindings), grouped by family, with
the three option interfaces and their fields. The provider's **raw channel** is
declared too: ten keys that reach the upstream SDK untouched, with a test proving
each arrives and a control refusing any key Caliber consumes itself, because such
a key is swallowed rather than forwarded.

**Neither of them is "the governor."** `Governor` is a class inside the shared
engine — the composition of the window law, the pacing signal and the per-flow
bucket. Both SDKs use it. Calling either side "the governor" re-imports the old
mechanism axis and is the exact confusion that drifted the previous agent. The
same holds for `Cluster`: a fleet feature a provider usually wants, not a
definition of what makes the provider side the provider side.

**The directory names are now the design's.** They were the agent's, inherited
from the old **mechanism** axis — `caliber-governor` for congestion control and
`caliber-fork` for the AI-SDK adapter — and every document took the wrong axis
from them. On 2026-11-29 they were renamed: `Caliber-Provider-SDK/` and
`Caliber-User-SDK/`.

The clearest evidence of the drift was `Caliber-User-SDK/README.md:8` —
*"Nothing here is new policy. It is the wiring."* That sentence was accurate
about the plumbing that got built and wrong about the role the side plays. A
side described as plumbing cannot be sold as control. It is deleted, and both
READMEs now open by naming their driver and what that driver may do.

The npm package name is `caliber-provider-sdk`, matching the directory.

**The product is the absence of a worry.** The user drifts, thinks out loud,
talks to the agent, and does not manage their own context or watch a meter. The
provider runs a fleet end to end without over-provisioning against latency.
Nobody does the pipe's job in their head.

### Why it saves money — the argument

Two mechanism families, both carried by both sides.

**Shaping** (`cake`, `codel`) controls the tokens in and out: how the rate is
divided between concurrent traffic classes, and how long a request waits before
its bytes leave.

**Congestion control** (`yeah`, with Reno and Vegas inside it) runs **in
reverse**: ordinary congestion control reacts to loss after the fact, while this
one is computed client-side against the provider *before* the queue can form. It
watches round-trip time, keeps a floor under it, and sets the window so the
provider never reaches the point of refusal.

**That is where the money is — not in the tokens that work, in the tokens that
fail.** A 429 is a failed turn, a retry, and the whole context sent again. The
governor's own benchmark: ungoverned 399 of 400 lost, governed 15. Every one of
those 384 losses is a full context re-sent. Figure `07-reno-vs-vegas` draws the
comparison — *the rate Reno offers and loses, and the rate Vegas never offers*.

**And because both sides hold both families, the argument runs both ways:** the
user's adapter can shape and congest its own outgoing flow; the provider's SDK
can shape and congest everything arriving through its server. Same tools, two
ends of the same pipe. That is what makes an agreement possible instead of a
one-sided imposition.

### The user controls the distribution — speed is only one axis of it

The argument the README leads with, because no other SDK does it.

It is **not** a fast-versus-slow dial. It is the **whole token distribution**:
which flow gets how much, which traffic class each flow runs at, which endpoint
carries it, how much burst is spent now rather than later, and whether a send
happens at all. Everything the provider can decide about arrivals, the user can
decide about departures — over the same tokens, from the other end of the same
pipe.

Distribution is also where the money is, because the money is not in the tokens
that work — it is in the tokens that fail:

- a paced request never builds the provider's queue, so it is never refused;
- a retry re-sends the whole context, the largest single cost in a long session;
- a steady stream keeps the prompt cache warm, so the re-sent prefix bills at the
  cached rate;
- a controlled flow keeps the reasoning chain shorter, and reasoning is most of
  a reasoning model's output.

A user can deliberately choose slower, and end a long session paying a fraction
of an unpaced one — because they shepherd latency, token flow and consistency,
and the bill follows the shepherding. **But slow is one axis. The others are
flow, class, endpoint, burst and deferral, and they are the rest of the surface.**

**Measured, and only this far:** `eval/README.md:75-83`, same prompt, six arms.
Caliber at 240 000 tokens/min: **$0.0001148** per turn against **$0.0001364**
unpaced — 16% cheaper, 560 output tokens against 668. One turn. The session-level
compounding has never been run. **That is a lane, not a claim.**

### Why this ends the argument

Today the dispute has no resolution because only one side holds a knob: a
provider inserts features, features cost tokens, and the user has no instrument
to answer with. The argument is rhetorical and the side holding the queue wins by
default.

Collyrida makes it technical. **Both tables hold the keys.** We never decide how
fast is right; we hand both sides the same instrument and let them settle it.
**That is the neutrality — not a posture, the design.** Neither side can be
annihilated, because both can move.

### The measuring instrument

**`muse-spark-1.3-contributor` at effort `max`** — the instrument that measures
the whole of collyrida from both sides. It is the default model in the live
config and the model every figure in `eval/` was measured against. It is a
reasoning model whose own thinking length varies widely, so any single
measurement must be repeated before it is believed. Measure the provider side
against the same instrument, so the two sides' numbers are comparable.

**Neutrality has an axis, and it is provider against user.** We ship both
drivers and take no side between them. We are openly against a third party, and
that opposition sits on a different axis.

**Code-mode**, stated accurately: a tool-use pattern where the model writes code
as a compact executable plan; intermediate data stays inside one sandbox and
only the final value returns; progressive discovery pulls tool definitions on
demand instead of loading the whole catalog per request. It is a real context
economy — it reduces how much context exists.

What it does not do is give the user the wheel. The sandbox is the provider's
execution environment, so its savings land on whoever controls that environment.
Collyrida governs the *delivery* of whatever workload arrives, including one
shaped by code-mode. The two sit at different layers and compete for the same
budget line, which is why they read as rivals.

**Held as a question, not a claim:** code-mode may *increase* the need for
shaping. A compact plan runs many operations in one sandbox and returns a small
value — long quiet, a dense burst, then a trickle. Bursty traffic is what
overflows a queue. Unmeasured.

### The frame: the Midas Bank

The easter egg is the argument, not decoration on top of it.

*「C」 — The Money of Soul and Possibility Control* (2011, eleven episodes, Kenji
Nakamura, Tatsunoko). Kimimaro Yoga is drawn into the **Financial District**,
where the currency is **Midas Money**, issued by the **Midas Bank**. Every
entrant has an **Asset** that embodies their future. Deals are fought for money,
but the real stake is the future: lose enough and a person becomes hollow —
alive, with nothing ahead.

**The currency is collateralised by the future of people who never signed.** A
country's possibility is spent, and the spending does not appear on any ledger
its citizens can read. The name is exact: **Midas** — everything turns to gold
and the gold is worthless because nothing else is left. The Bank is named for
the curse, not the gift.

| the show | the product |
| --- | --- |
| Midas Bank / Financial District | the provider and its SDK |
| Midas Money | tokens |
| the Asset — one's possibility | the user's context and remaining capacity |
| a Deal | one request |
| losing a Deal and paying anyway | a 429, a retry, the whole context re-sent |
| a future spent by people who never signed | a bill for a queue the user never chose |
| an Entrepreneur with no Asset of their own | a user with no controller |

The thesis and the product are the same sentence: **the one who cannot see the
ledger pays with something they cannot see.** Neutrality survives the frame
intact, which is why it is the right frame and not a cheap one. **The Midas Bank
is not a villain. It is a bank.** It issues the currency and is entitled to its
window. Mikuni is not a hero either — he wants to control the District, not free
anyone from it. The show's position is that the system is the system, and the
only real question is whether you hold a controller inside it.

---

## The measured state of the world

Read this before planning anything. Three trees, three different conditions.

### 1. The proof site — `D:\OPENCODE-SRC\lean-cover`

Toolchain pinned `v4.36.0`. `lakefile.toml` declares `defaultTargets = ["Cover"]`
with **nineteen** roots. Mathlib is required at `v4.36.0`.

**Thirty-one `.lean` files, nineteen of them build roots.** Measured 2026-11-30, plus `CaliberGovernedAdapter` 2026-12-18. The
table below lists the nine that were read whole when this section was written;
seven more joined them (`CaliberEnvelope`, `CaliberWeights`, `CaliberWelford`,
`CaliberStride`, `CaliberDepth`, `CaliberDefer`, `CaliberRoute`) plus
`Precedence` and `Expander`. The receipt covers **137 theorems across seventeen
namespaces**, zero `sorryAx`, zero custom axioms.

| file | lines | what it proves |
| --- | --- | --- |
| `Caliber.lean` | 392 | the window stays in [1,16] across all six transitions (real-valued model); the CoDel pace rule is non-negative, capped, and zero exactly below one; **and** the NaN / negative / Infinity poisoning counterexamples together with the guarded fix (`observeGuarded_usable`, `guarded_baseline_pos`, `guarded_pace_eq_codelPace`) |
| `CaliberActuator.lean` | 204 | the integer truth: `rateFor_le`, `rateFor_full`, `effectiveRate_pos`, `shed_zero_below_eight`, `shedFixed`, `deficitOf_zero_rate`, `interactive_never_paces`, `fairShare_le_pool` |
| `CaliberGovernor.lean` | 338 | the bucket recurrence, `debtFloor`, `deficit_le_cap`, `recovery_bounded`, the partition law `share_sum_le_pool`, the composed delay, and **the billing**: `owed`, `turn_charge_is_billed`, `owed_none_zero`, `billedOf`, `billed_ge_input` |
| `CaliberPool.lean` | 250 | `pick_mem`, `pick_exists`, `last_healthy_survives`, `demoteGuard`, `guard_fixed_never_empties`, with `applyLossBuggy` kept executing as the counterexample |
| `CaliberCluster.lean` | 164 | the root bucket, `cluster_delay_ge_root`, `cluster_delay_le`, `split_sum_le_global` |
| `CaliberAdapter.lean` | 107 | `concurrent_instants_equal`, `queued_strict_mono`, `queued_vs_concurrent`, `queued_single`, `queued_zero_delay_no_spacing` |
| `CaliberProvider.lean` | 109 | `pickFactory_mem`, `pickFactory_prefix`, `head_wins`, `no_prefix_no_factory`, `explicit_wins` |
| `CaliberReport.lean` | 84 | `report_mem`, `no_source_no_rows`, `absent_is_not_zero`, `row_count_*` |
| `CaliberFlow.lean` | 61 | `spacing_needs_both` — the conjunction: a positive pace **and** a reservation, either one missing collapses spacing |

Two things about this body of work that deserve stating plainly:

- **The proofs found real defects and say so.** The zero-share hole (a share
  flooring to zero ran unlimited), the inert shed below window 8, the fix for
  the first being worse than the bug, the pool demoting its last endpoint, and
  the spacing conjunction. Each is a theorem plus a counterexample kept alive.
- **The modelling is honest about its own limits.** `Caliber.lean` models the
  window as a real and says the integer truth lives in `CaliberActuator.lean`;
  `CaliberPool.lean` says the model has no clock so the cooldown return is
  proved by test, not here.

**Three defects in the proof site itself, all measured:**

1.  `AxiomAudit.lean` imported eight modules and audited 35 theorems, and did not
   import `CaliberFlow` — so the newest cover file's theorems had no axiom
   receipt. **CLOSED 2026-11-29:** the audit now imports all 18 build roots and
   receipts **116 theorems across 16 namespaces**, and the gap was wider than
   this line knew — `Precedence` (13 theorems) and `Expander` (7) had no receipt
   either, because counting only the `Caliber*` files hid them.
   `scripts/check-receipt-coverage.mjs` now compares the roots in
   `lakefile.toml` against the imports in `AxiomAudit.lean`, because the lock's
   own check passed while whole modules were missing.
1.  `lakefile.toml:22-25` records that `Axioms.lean` carries **8 errors of its
   own** and that `Ax2`/`Ax3` pull Mathlib modules whose artifacts fail to read
   under load. They are deliberately not roots. `Axioms.lean` sits in the tree
   with a known-broken body.
1.  Three `.bak-20261127-*` files remain (`Caliber.lean`, `Axioms.lean`,
   `lakefile.toml`).

**Not verified this session:** a fresh `lake build`. The last recorded run was
18 286 jobs, exit 0. Build serially — `LAKE_JOBS=1` — because parallel Lean on
this machine fails as a read error naming a different `.olean.private` each run.

### 2. The repo — `D:\OPENCODE-SRC\collyrida`

Git, branch `main`, 14 commits, no remote. Two directories.

**`Caliber-User-SDK/` — the user driver.** 17 TypeScript sources, 18 test suites,
two built trees, the whole evaluation.

```
README.md                 9 129 b
caliber-freeze.json       4 496 b   sha256 of the frozen build
src/caliber/                       11 modules: types, yeah, codel, cake,
                                   governor, cluster, pool, report, metrics,
                                   service, index
src/caliber/adapter/                4 files: caliber-adapter, provider,
                                   provider-openai, provider-openai-compatible
test/                              25 suites (measured 2026-11-30)
dist-caliber/                      11 modules + adapter/12
dist-collyrida/                    11 modules + adapter/12
eval/                              8 scripts, 5 JSON, 12 PNG, 12 SVG, README
tsconfig.caliber.json
tsconfig.collyrida.json
```

**No `package.json`.** The tree is a source tree plus builds plus tests plus
evaluation; it is not a package yet. Lane 6 gives it one.

The suite count is **9, not 10**: `test/caliber-executor.test.ts` was a
byte-identical duplicate of a suite in the live tree, whose subject
(`src/route/`) exists only there — measured, the live copy passes 5/5 where it
lives, and the fork tree holds no `src/route/` at all. It was removed, not
weakened; the coverage stays where its subject is.

The tree's suites cannot run in place: it carries no manifest and no
`node_modules`, so `bun test` there fails with *"Cannot find package
'effect'"* (8 pass / 8 fail across 10 files). Installing at the workspace root
was rejected — a root `node_modules` would be walked up by `opencode-dev`,
whose `@ai-sdk/openai-compatible` is patched, and shadowing it would disturb the
live tree. All 33 relative imports across both trees' 20 suites resolve
(measured with a static resolver: 0 unresolved).

**`Caliber-Provider-SDK/` — the provider driver.** Complete, and green.

```
README.md                 580 lines, complete
adapter/                  6 .ts bindings (openai, openai-compatible,
                          provider, provider-openai,
                          provider-openai-compatible, caliber-adapter)
proofs/                   11 Lean + METHOD.md + lakefile + manifest + toolchain
src/caliber/              11 modules
test/                     14 suites (measured 2026-11-30)
dist/                     built: 11 modules + 6 bindings
demo/                     bench-head-to-head, dummy-caliber,
                          caliber-exports-probe
package.json              exports -> ./dist/src/caliber/index.js and
                          ./dist/adapter/*.js — all 14 targets exist
```

**Measured 2026-11-29, after the repairs Lane 1 called for:**

- `bun run build` → exit 0, no diagnostics.
- `bun demo/caliber-exports-probe.mjs` → **`EXPORTS-OK`**, all 7 entry points
  loading and their real export names listed. Before the repair: *"EXPORTS-FAILED
  7 of 7 entry points do not load"*, every one with `Context.Service is not a
  function`.
- Every one of the 14 `exports` targets resolves to a file that exists.
- `bun test` → **98 pass / 0 fail** across 11 files, 365 expect() calls.

**What the repair was.** The manifest declared `effect: ^3.0.0`, so bun
resolved Effect 3.22.5 — and Effect 3 has no `Context.Service`, which is what
`src/caliber/service.ts:18` builds the service tag from. The package now
declares `effect: 4.0.0-beta.83`, the exact build the live tree runs through
its workspace catalog, so both ends of one pipe run one Effect. Two suites had
never run in their lives, because the package could not install; one of them
asserted an environment switch the engine had deliberately removed.

**The evaluation is the strongest asset in the repo.** `eval/README.md` carries
the measured case:

- `@ai-sdk/openai` loses the **entire thinking chain** — 96–192 characters on
  the wire, none delivered, **0/6 runs**, and reasoning never precedes content.
  `@ai-sdk/openai-compatible` and Caliber: 6/6, whole, in order.
- Answer text byte-identical between wire and application in **36 of 36 runs
  across six arms**. Shaping degrades nothing.
- SDK overhead from first delta to first part: **0 ms on every arm**.
- Shaping costs no tokens: every arm within the model's own reasoning-length
  variance.
- **The wait lands on the request, never the bytes**: time-to-first-byte moves
  3 042 → 7 114 ms as the rate drops, while inter-chunk gap stays 39–44 ms.
- Under concurrency: three streams depart **3 796 / 7 733 / 23 334 ms**, spread
  19 538 ms, all complete. Without the queue they would leave together.
- A 429 reaches the application intact with its status and message, and the
  governor counts the loss.
- **An abandoned request keeps its slot** — a second request departed 2 563 ms
  where the same request alone departed 963 ms. Latency cost, not correctness,
  one pace deep, and **not fixed**.

**Twelve figures exist as PNG and twelve as SVG.** `eval/svg/` is **not** empty —
it holds twelve SVGs, measured with `glob` on 2026-11-29, which corrects an
earlier reading of this file. The render script writes `svg/*.svg` and
`caliber-eval-verify.mjs` verifies them; Lane 7 re-runs both and reads their
exit codes rather than counting the directory.

Figure `07-reno-vs-vegas.png` exists, and `eval/README.md:220` describes it: *the
rate Reno offers and loses, and the rate Vegas never offers*. So the
Reno/Vegas comparison is real and drawn, even though the governor README's layer
table names only three algorithms.

### 3. The live tree — `D:\OPENCODE-SRC\opencode-dev\packages\llm`

Not a git repository. Two source trees, two builds, and the two lanes.

| path | state |
| --- | --- |
| `src/caliber/` | 12 `.ts` + `adapter/` 5 files (one is a `.bak-20261127`) |
| `src/collyrida/` | 12 `.ts` + `adapter/` — **hash-identical to `collyrida/Caliber-User-SDK/src/caliber/`, all 15 files, 0 differing** |
| `dist-caliber/` | 11 modules + `adapter/` 12 files |
| `dist-collyrida/` | 11 modules + `adapter/` 12 files — **hash-identical to the repo's `dist-collyrida/`, all 15 files, 0 differing** |

**What collyrida actually changed, in source, 7 of 15 files:**

| file | caliber | collyrida | delta |
| --- | --- | --- | --- |
| `adapter/caliber-adapter.ts` | 20 635 | 23 726 | +3 091 |
| `governor.ts` | 6 696 | 8 927 | +2 231 |
| `codel.ts` | 1 091 | 1 664 | +573 |
| `pool.ts` | 4 740 | 5 115 | +375 |
| `adapter/provider-openai-compatible.ts` | 1 419 | 1 751 | +332 |
| `service.ts` | 6 227 | 6 486 | +259 |
| `types.ts` | 1 591 | 1 748 | +157 |
| `yeah`, `cake`, `cluster`, `report`, `metrics`, `index`, `adapter/provider`, `adapter/provider-openai` | — | — | unchanged (8 files) |

So collyrida = caliber + the three Lean-driven repairs (the CoDel ingest guard,
the pool demote guard, the billing settlement) + the config plumbing. The
congestion law, the fair share, the cluster ceiling, the report and the metrics
are untouched.

**The live config, measured** (`C:\Users\Saimono\.config\opencode\opencode.jsonc`):

| entry | build | endpoint | tin |
| --- | --- | --- | --- |
| `EasyCLIProxyAPI` (line 921) | `dist-collyrida/adapter/provider-openai.js` | `http://127.0.0.1:8317/v1` | `interactive` |
| `refuseless` (line 1159) | `dist-caliber/adapter/provider-openai-compatible.js` | `https://api.refuseless.com/v1` | `interactive` |

Default model `cpa-gui/muse-spark-1.3-contributor` (line 336) — the dummy, on the
collyrida lane.

**A tuning block now exists** — `TUNING_DERIVATION` in `types.ts`, added by item
3.2, one derivation per config field. Before it, a scan for
`sustainable|burst|targetLatency|codel|toolSizing|interactiveNeverPaced` returned
only two unrelated `"enabled": true`, and both entries were `interactive` with
`interactiveNeverPaced: true`, so by `CaliberActuator.interactive_never_paces`
**the pacing path charged and never delayed on either lane.** The block is what
makes the shaping testable; the lanes themselves still run the default values
until a later item sets them.

**Why the lanes are split, and it is not lane discipline:** the agent was
rebuilding the adapter under a live session, overwriting caliber in real time
while the session was running through it. The frozen build is the floor the
conversation stands on. `refuseless` on `dist-caliber` is correct and must not
move; `cpa-gui` on `dist-collyrida` is the lane under test.

**The double charge, located in code:**

- `adapter/caliber-adapter.ts:366` — paces on the **endpoint scope** with the
  request estimate.
- `adapter/caliber-adapter.ts:502` — paces on **`MODEL_SCOPE`** with
  `promptTokens(options)`.
- `adapter/caliber-adapter.ts:458` and `:485` — settles on `MODEL_SCOPE` with the
  provider's bill.

Measured against a local server with a known bill of 604: model scope **604**,
endpoint scope **24**, total **628**. The 24 is the prompt half counted twice
(`eval/README.md:149-165`, stated there as 4% and honestly).

**One claim I could not confirm, and it matters.** The brief says the initial
prompt was baked into the adapter. Measured this session: **it is not there.**
All 86 `.ts` files under `packages/llm/src` were scanned for `Midas`,
`Saimonokuma`, `Violet`, `possibility control` — zero hits. All 15 built `.js`
files under `dist-collyrida` — zero hits. No line in the collyrida adapter
exceeds 200 characters. No line in `opencode.jsonc` exceeds 300.

So either it was removed before this session, or the cost rise came from
somewhere else. **It is listed as open, not as fact.**

**A second candidate for the cost rise, also open:** the two lanes run
*different models*. `cpa-gui` is `muse-spark-1.3-contributor` at effort `max` —
a reasoning model whose own eval shows 560–700 output tokens per turn.
`refuseless` is `deepseek-v4.1-flash-fast`. Comparing their bills compares two
models, not two adapters.

---

## The repo tree as delivered

This is the shape the repo must have when the project ships. Everything below
is either already true or is the target of a lane.

```
collyrida/
├── README.md                     THE RELEASE FRONT DOOR. Must carry: the two
│                                 drivers stated as the axis on the first
│                                 screen; measured SVG for BOTH sides, each
│                                 with its regeneration command; the Midas Bank
│                                 easter egg as the argument; the three
│                                 citations; the Symbiose Fragment Dedica; the
│                                 ko-fi link; both licences; and a "what this
│                                 is NOT verified to do" section
├── ROADMAP.md                    this file
├── TODO.md                       the working list
├── initial-prompt.md             the build brief
├── LICENSE-AGPL-3.0              the user side's default
├── LICENSE-EUPL-1.2              the provider side's default
├── LICENSING.md                  the dual-licensing stated once, per
│                                 directory, so no document contradicts it
├── docs/
│   ├── the-two-drivers.md        the axis, stated for both sides
│   ├── the-window.md             what the provider sets, and why each bound
│   ├── the-wheel.md              what the user holds, each control paired
│   │                             with the fence that bounds it
│   ├── the-ledger.md             the two ledgers over turns, drawn
│   ├── method.md                 how the proofs were obtained, what they cost
│   ├── citations.md              Saimonokuma / Nova & Violet / the reserved one
│   ├── symbiogen.md              the dedica, numbered from the poem
│   └── figures/                  SVG ONLY, both sides, each with its command
│
├── Caliber-User-SDK/           the user driver
│   ├── README.md                 opens by naming the driver and what it holds
│   ├── package.json              NOT YET — the fork becomes a package at Lane 6
│   ├── src/caliber/              11 modules + adapter/4
│   ├── test/                     25 suites (measured 2026-11-30; the tenth was a duplicate of a live-tree suite)
│   ├── eval/                     8 scripts, 5 JSON, README, and
│   │                             svg/ — 12 SVG exist and 12 PNG exist
│   ├── tsconfig.caliber.json
│   └── tsconfig.collyrida.json
│
├── Caliber-Provider-SDK/       the provider driver
│   ├── README.md                 opens by naming the driver and the window
│   ├── package.json              exports resolve to files that exist (14/14 verified)
│   ├── src/caliber/              11 modules
│   ├── adapter/                  6 bindings
│   ├── test/                     14 suites (measured 2026-11-30)
│   ├── demo/                     bench-head-to-head, dummy-caliber,
│   │                             caliber-exports-probe
│   ├── dist/                     built output
│   ├── eval/                     DOES NOT EXIST TODAY — the provider's own
│   │                             measurement, scripts + JSON + SVG
│   ├── proofs/                   the mirror, hash-verified, never a build site
│   └── tsconfig.build.json
│
├── profiles/                     ← Lane 6: the two artifacts as DATA
│   ├── caliber-user-sdk.profile.json
│   └── caliber-provider-sdk.profile.json
│
└── .github/workflows/
    └── release.yml               two zips from one tree, TWO SEPARATE
                                  GITHUB RELEASES, proven locally first
```

**The proof site is not in the repo.** `D:\OPENCODE-SRC\lean-cover` is its home
per the Lean ruleset; the repo carries a hash-verified mirror under
`Caliber-Provider-SDK/proofs/` and never builds there.

**The live tree is not in the repo.** `opencode-dev` is where the lanes run;
the repo holds the sources those builds come from. The sync control compares
them file by file and fails loudly on drift.

---

## The lanes, in order

### Lane 1 — Restore the provider SDK's body

**The blocking defect.** `Caliber-Provider-SDK/src/` is empty, so the provider-side
package cannot build, cannot be imported and cannot be tested. Until this is
closed, the provider zip has nothing to ship.

The body exists: `opencode-dev/packages/llm/src/collyrida/` holds the same 15
files, hash-identical to the fork's source. The provider SDK needs them,
minus the fork-specific adapter wiring.

- Copy the 11 engine modules into `Caliber-Provider-SDK/src/caliber/`.
- Reconcile `package.json`'s exports with what actually gets built.
- Restore the suites the README describes, or amend the README to what exists.
- Restore or remove `demo/` — the README names three scripts.

**Done when:** `npm run build` produces a `dist/` whose every `exports` target
exists, a probe imports through the map and prints `EXPORTS-OK`, and
`npm test` runs green.

**CLOSED 2026-11-29.** The body was already in the tree; what was missing was
the ability to *load* it. The package declared `effect: ^3.0.0` and the engine
needs Effect 4's `Context.Service`, so every entry point threw on import. The
manifest now pins `4.0.0-beta.83` — the build the live tree runs — the Node
types and the two AI SDK peers were added as dev dependencies, the build config
names the Node types explicitly, and two suites with fork-shaped import paths
were repaired to this tree's layout. Measured after: build exit 0, probe prints
`EXPORTS-OK`, all 14 export targets exist, **98 pass / 0 fail across 11 files**.
The fork tree's duplicate executor suite was removed in the same change — it
was byte-identical to a live-tree suite whose subject does not exist here.

### Lane 2 — Declare the axis

Rewrite both READMEs so each opens by naming which driver it is and what that
driver is allowed to do. Keep every measured number; replace the framing.

- `Caliber-Provider-SDK/README.md` — opens as the provider's driver. Its six
  tuning values are the window, stated as the window.
- `Caliber-User-SDK/README.md` — opens as the user's driver. `:8` is deleted and
  replaced with what the user actually holds.

**Done when:** neither README can be read as the whole product, and neither
describes its own side as plumbing.

**CLOSED 2026-11-29.** `docs/the-two-drivers.md` (169 lines) and both READMEs were
written anew, never restored — the partner deleted the old pair because they said
opposite things. Drift control on all three: zero occurrences of "the governor"
as a side, zero of "plumbing", zero of "just the wiring", zero of "integration
side". Both locks exit 0. Still owed from this lane: `docs/the-window.md` and
`docs/the-wheel.md`, which the tree listing names and which do not exist yet.

### Lane 3 — Settle the live lane's cost

Three separable causes. Do not merge them.

1.  **The double charge.** Endpoint scope 24 + model scope 604 = 628 against a
   bill of 604. One scope must stop counting the prompt half. This is proved
   territory: the settlement theorems already exist, the defect is that two
   scopes both charge.
1.  **No tuning block.** Both entries are `interactive` with
    `interactiveNeverPaced`, so the pacing path charges and never delays. It
    cannot demonstrate shaping in that state. A tuning block must exist with each
    value derived from a measurement.

    **CLOSED 2026-11-29.** The block is `TUNING_DERIVATION` in `types.ts`, one
    derivation per field (measured, proved or unmeasured), and
    `test/caliber-tuning.test.ts` refuses a field without one. The check found a
    real defect: `codelIntervalSamples` (32, the old sample-array size) was still
    passed as CoDel's `sigmaMultiple`, so production ran 32 sigmas while the CoDel
    test proved 3 — measured at governor 0 ms against a 3-sigma CoDel's 93 ms. The
    field is now `codelSigmaMultiple`, default 3, wired correctly and mirrored
    across all three trees.
1.  **The unexplained 120–180%.** Measured absent: no baked prompt in any source
   or build. The leading open candidate is that the two lanes run different
   models. This needs a controlled comparison — same model, same endpoint, one
   arm per adapter — before any fix is claimed.

**Done when:** one governed turn through the collyrida lane reports one bill
matching the provider's, a tuning block exists with derived values, and the
cost comparison is between two adapters rather than two models.

### Lane 4 — Give the user the same surface the provider has

**Not a restraint. A mirror.**

**And do not count the knobs.** `tin` and `flow` are two words. The controller
behind them is eighteen mechanisms. Judging the surface by the declaration count
is the error that already produced "the fork is just the wiring" — and it
produced "the user's surface is thin" twice in one session.

A governor is not judged by how many knobs it has. It is judged by what it does
on your behalf. This one opens, sheds, halves, recovers, paces, serialises,
defers and re-routes for the user, unprompted.

The provider controls a **distribution**: how the budget splits across traffic
classes (`cake.ts:19-31`, weights 100/50/12), across endpoints (`pool.ts`),
across regions and processes (`cluster.ts`), plus the envelope itself
(`types.ts:54-61`) and the per-scope law.

The user controls the **same tokens from the other end of the same pipe**, and
gets the same classes of operation over departures:

| the operation | the provider's side | the user's side |
| --- | --- | --- |
| **weight** | class weights 100/50/12 | weight its own flows: the live session, compaction, titles, embeddings |
| **route** | `EndpointPool` across its servers | choose endpoint or provider per flow |
| **split** | `Cluster.split` across regions | split its own budget across its own tasks |
| **envelope** | the seven config values | its own budget, burst and patience |
| **defer** | pace arrivals at the server | pace departures from the client, and defer a send outright |
| **law** | the per-scope window law | its own window behaviour per flow |

**The nesting rule, and it is the only asymmetry:** the provider's total bounds
the sum; the user's distribution happens inside it. A user who sets a larger
total than the provider allows gains nothing. **Inside the total, the user's
freedom is complete — a distribution, not a tightened copy.**

**That is what "both tables hold the keys" means concretely:** the same
operations, on both sides, over the same tokens, from opposite ends.

**And this is why latency was the wrong headline:** fast or slow is one axis of
the distribution. The rest are which flow, which class, which endpoint, how much
now versus later, and whether to send at all. A user who only had a speed dial
would still be losing; a user who can move the distribution is not.

**What is already built, and already running on the user's behalf — five of the
six operations:**

| the operation | how it already acts for the user |
| --- | --- |
| **weight** | `tin` declares a class; `fairShare` applies 100/50/12 to it |
| **route** | `EndpointPool` demotes a failing endpoint and re-routes without being asked |
| **split** | `fairShare` divides the budget across the user's active flows by weight |
| **defer** | the bucket deficit paces, `FlowQueue` claims the slot before sleeping, `interactive` exempts |
| **law** | the per-scope window law opens, sheds, halves and recovers — per flow, per scope |

All five are automatic. They act whether or not the user thinks about them. One
two-word declaration — `tin` — cascades the entire shaping and congestion chain:
weight, share, rate, bucket drain, deficit, pace, queue slot.

**So the controller is not thin. The controller is the engine, it is complete,
and it is live.** What is partial is the **voice**: the ability to *declare* what
those five should do rather than accept the default.

**The one operation genuinely absent: the user's own envelope.** The user cannot
declare its own budget, burst or patience. It lives entirely inside the
provider's numbers — and that is the gap that matters, because it is the one that
says the user is still a guest in the provider's arithmetic.

**Two refinements sit in the tree unplugged** — `StrideScheduler`
(`cake.ts:39-61`, built and never called) and `TIN_MAX_DEPTH` (`types.ts:36-40`,
declared and never read). They add *choice* to the split and the depth. They are
not the missing controller, and calling them that undersells what is already
built.

**Done when:** the user can declare an envelope of its own, and each of the five
automatic operations gains a declaration for when the default is not what the
user wants — with a proof or a measurement per operation.

**CLOSED 2026-11-29.** The envelope is `CaliberEnvelope` (budget, burst,
patience) nested over the fence by `nestEnvelope`, proved in
`lean-cover/CaliberEnvelope.lean`. All five operations are declarable: weight
(`CaliberWeights` into `fairShare`), split (`StrideScheduler`, now called), law
(`TIN_MAX_DEPTH`, now read), defer (`deferWhenCapped`), route
(`EndpointPool.pick(preferred)`). Three of the five fragments exposed a real
defect in our port rather than adding a feature. Measured: 132 pass / 0 fail
across 18 files; `ENVELOPE-PROBE-OK`, `STRIDE-PROBE-OK`, `DEPTH-HUNT-OK`,
`DEFER-HUNT-OK`, `ROUTE-HUNT-OK`.

**CONTINUED 2026-11-30.** The lane gave the user a surface; it did not give them
anything to *pick up*. Twelve presets now do — four per family, control and money
and congestion — and the congestion family needed its lever built first, because
`maxWindow` was not configurable at all. That fragment is a full Lean cycle:
proved in `CaliberActuator`, then ported into `CaliberConfig` and `Governor`. See
*The user's three families, and the twelve presets* above for the ladders and the
measurements.

### Lane 5 — Welford: the measured target

**The one shaper that is missing.** The family is cake, codel, Welford. Two are
in the code; the third is in neither the code nor the documents.

What Welford buys, concretely:

- **O(1) running statistics** instead of `codel.ts:10`'s `samples: number[]`
  capped at 32 with `Math.min(...this.samples)` recomputed on every observe.
- **Variance and jitter**, which the engine has never tracked — `yeah.ts:89`
  smooths the mean only.
- **A derived `targetLatencyMs`.** This is the real prize: target latency is the
  one number in the whole engine still typed by hand — a fixed 2000 ms for every
  provider — when it should come from the measured spread. A noisy link and a
  clean one do not deserve the same target.

The work is a normal Lean4-agile cycle, and it is a good one because the
arithmetic is clean:

1.  **RED** — a failing test: a stream of RTT samples produces a variance that
   matches a two-pass computation to within a stated tolerance, and a stream with
   one huge outlier does not move the mean by more than a stated bound.
1.  **MODEL** — Welford's recurrence in Lean: `n`, `mean`, `m2`; the update
   `delta = x − mean`, `mean' = mean + delta/n'`, `m2' = m2 + delta·(x − mean')`.
   State the invariant that `m2 ≥ 0` and that variance is `m2/n`.
1.  **COUNTER** — a counterexample hunt: the naive `sum of squares` formula loses
   precision on large values; that is the whole reason Welford exists, and it
   should be *shown* as a theorem about the naive form, not asserted.
1.  **PROVE** — `m2 ≥ 0` at every step, `variance = m2/n`, and the O(1) memory
   bound. The recurrence is integer-friendly if the model scales samples, so
   `omega` may carry most of it.
1.  **PORT-BACK** — replace the CoDel sample array with the running statistics,
   derive `targetLatencyMs` from the measured spread, show the diff.

**Done when:** Welford's recurrence is proved in `lean-cover`, ported into
`codel.ts` or a new `welford.ts`, the CoDel target is derived rather than typed,
and the suite proves the derived target on a clean link and a noisy one.

**CLOSED 2026-11-29.** Proved in `lean-cover/CaliberWelford.lean` (`m2_mono`,
`m2_nonneg`, `fold_m2_nonneg`, `variance_nonneg`), ported to `welford.ts`, and
`codel.ts` now derives `targetLatencyMs` as three sigmas of measured spread.
`test/caliber-codel-target.test.ts` proves it on a clean link (50 ms) and a noisy
one (wider). The variance is the **sample** form `m2/(n−1)`, not the `m2/n` this
section originally named — the reference implementation `WelfordAccumulator.cs`
pins the sample form, and the reference wins.

### Lane 6 — Two profiles, as data

The doctrine was written before any code and is still right
(`Agent-written-todos.md:54`, `:62`): two artifacts, one source tree, two
declared build profiles, neutral code with different defaults and entry points,
the framing in the docs only.

This is where the product names get decided — not before.

**Done when:** both zips build from one tree by profile, each unpacks to a tree
whose tests pass, and each carries byte counts and sha256.

**CLOSED 2026-11-29.** `profiles/caliber-user-sdk.profile.json` and
`profiles/caliber-provider-sdk.profile.json` declare each driver as data: the
engine modules it carries, its build config and command, its output directory,
its entry points, its includes, its defaults, and which of its suites ship.
`test/caliber-profiles.test.ts` holds the axis — both profiles name the same 13
engine modules, that list equals the tree, and no driver claims a file under the
other's directory. `scripts/pack-profile.mjs` builds an artifact from a profile,
so the split stays data rather than a second build script that can drift.
Measured: `caliber-user-sdk.zip` 84 files / 551 556 B, `caliber-provider-sdk.zip`
65 files / 140 747 B, each with its sha256 recorded beside it. Unpacked and run:
**user 137 pass / 0 fail across 18 files, provider 98 pass / 0 fail across 11**.
That number was 143/19 before the profiles declared scope: every failure came
from a suite that reaches outside the driver — the old era build, the other
driver, the repo's profiles, or an absolute path on this machine. Those are repo
checks, they are false inside a shipped copy, and the packer now drops them by
name and prints what it dropped.

### Lane 7 — Measure both sides, draw both sides

The root README carries **measured SVG for both drivers**, and the provider
side has never been measured at all.

**The user side exists and is strong** — `Caliber-User-SDK/eval/README.md`:

- `@ai-sdk/openai` loses the entire thinking chain, 0 of 6 runs; the compatible
  path and Caliber carry it whole, 6 of 6.
- Answer text byte-identical in 36 of 36 runs across six arms.
- SDK overhead 0 ms on every arm.
- Time-to-first-byte moves 3 042 → 7 114 ms with the rate, inter-chunk gap stays
  39–44 ms. The wait lands on the request, never the bytes.
- Three concurrent streams depart 3 796 / 7 733 / 23 334 ms, spread 19 538 ms.
- A 429 arrives intact and is counted.
- An aborted request keeps its slot — 2 563 ms against 963 ms. Not fixed.

**But all twelve of its figures are PNG.** `eval/svg/` is an empty directory
while `caliber-eval-render.mjs` writes `svg/*.svg` and `caliber-eval-verify.mjs`
verifies them. Both scripts would fail today.

**The provider side has no `eval/` at all** — `Caliber-Provider-SDK/` holds README,
adapter, proofs, src, test, demo, dist, package.json, tsconfig. Nothing measures
what the window costs a fleet.

Build the provider's own evaluation, and it must answer the provider's
questions, not the user's:

| what to measure | why the provider cares |
| --- | --- |
| the fleet ceiling under N endpoints | N endpoints each believing they may spend the full rate is the `N × budget` error |
| `Cluster.split` across many processes | coordination-free safety, and the reallocation it cannot do |
| the demote guard at its threshold | the last healthy endpoint must never leave service |
| the window episode under a provider-set rate | what the provider's own number does to latency |
| what the window costs a fleet over a long run | the number a provider actually buys |
| the report and the scrape | an operator who cannot trust the view cannot run a fleet |

**Done when:** every figure on both sides is SVG, generated by a script from
measurement JSON, carrying a number traceable to that JSON, with its
regeneration command printed in the README; every modelled figure says so in its
own subtitle; and `caliber-eval-verify.mjs` exits clean on both sets.

### Lane 8 — The release: documents, licences, citations

- Clone every Nova-Violet-Role README with git and read them whole to derive the
  shared document shape. The org habit is already visible here: both READMEs
  carry a "what is NOT verified" section. Keep it.
- **Write the root README** carrying, in this order: the two drivers as the
  axis; the measured SVG for both sides; the Midas Bank easter egg as the
  argument; the three citations; the Symbiose Fragment Dedica; the ko-fi link;
  both licences; the "what this is NOT verified to do" section.
- Write the citations: Saimonokuma in the terms of *C*; Nova and Violet as a
  Lean theorem that actually builds; one reserved citation.
- Write the Symbiose Fragment Dedica. **Read the poem first** — the four
  `Symbiogen-Foundation*.md` files decide the number and the description.
- **Settle the licences.** `Caliber-Provider-SDK/README.md:578` reads *"Private
  distribution. No licence attached; all rights reserved by the author."* That
  line and a public zip cannot both stand.
  - `LICENSE-AGPL-3.0` — the user side's default. It closes the network gap: a
    provider running the user's controller as a service must publish its
    changes.
  - `LICENSE-EUPL-1.2` — the provider side's default. The EU-compatible
    copyleft a provider can adopt without a procurement fight.
  - `LICENSING.md` — the shared engine is dual-licensed
    **AGPL-3.0-or-later OR EUPL-1.2**; each release artifact names the licence
    it ships under as its default. One source tree with two profiles cannot
    carry two exclusive licences without contradiction, so it carries a dual
    grant and each artifact declares its own default.
- The figure worth adding to both sides: the two ledgers over turns — what the
  governor charged against what the provider billed, before and after the
  accounting fix.

**Done when:** every figure regenerates from a printed command, every citation
is marked as framing over measured content, the ko-fi link is present and not
invented, and the licensing is stated once and contradicted nowhere.

### Lane 9 — The runner: two zips, two Releases

One workflow, two artifacts, **two separate GitHub Releases**:

- `caliber-user-sdk` — for users who want to seize control of their own flow.
- `caliber-provider-sdk` — the provider SDK. For providers who bound the window their
  users operate inside.

Each release carries its own zip, its own README, its own licence default and
its own measured figures. Two Releases, not one release with two files — the
two audiences are different and each must be able to read only its own.

Prove the packaging locally first: build both, unpack both, run the unpacked
tree's own tests, and record sha256 and byte counts **after** the write, never
from the packer's exit code alone.

**Done when:** the workflow produces both artifacts locally with hashes, both
unpack to trees whose tests pass, and nothing is enabled on GitHub without an
explicit go in the moment.

### Lane 10 — Close the proof site's own gaps

- Add `CaliberFlow` to `AxiomAudit.lean` and extend the receipt to its theorems.
  **DONE 2026-11-29** — and the gap was wider than this line knew: `Precedence`
  and `Expander` had no receipt either, because counting only the `Caliber*`
  files hid them. 2026-11-30 added a third gap the import check could not see:
  `CaliberActuator` was imported but never printed, so its thirteen theorems
  carried no receipt while the module sat as a build root. The receipt now
  covers 137 theorems across seventeen namespaces, and
  `scripts/check-receipt-coverage.mjs` compares the roots in `lakefile.toml`
  against the imports in `AxiomAudit.lean`, because a clean exit code never
  proved coverage.
- Decide what to do with `Axioms.lean` (8 errors of its own) and `Ax2`/`Ax3`.
  Do not delete them to make a build pass — that is a buried decision.
  **STILL OPEN, and the decision is the partner's.** Measured 2026-11-30:
  `Axioms.lean` fails with exactly the eight errors this line records (seven
  `n` where `end` belongs, one `floor_lt` cast mismatch, one unsolved goal), and
  all 34 declarations across the three files are carried by `Caliber.lean` and
  `Precedence.lean` — zero unique. They were moved out of the tree once and put
  back within the hour, because `lean-cover` is not under git and moving files
  there is not mine to decide. The evidence stands as a proposal, not an act.
- Remove the three `.bak-20261127-*` files, or record why they stay.
  **STILL OPEN.** They stay because they are the only historical copies of
  `Caliber.lean` and `lakefile.toml` that exist anywhere — `lean-cover` has no
  version control, so removing them destroys the record.

**Done when:** the axiom receipt covers every cover file, and the tree carries
no known-broken file without a recorded reason. The receipt half is **CLOSED**;
the `Axioms.lean` half waits on the partner.

---

## Finished means no caveat and no missing point

This is the gate the whole project is measured against. Nothing closes while an
item below is open.

- [ ] `caliber-provider-sdk` builds; every `exports` target resolves to a file that
      exists; a probe importing only through the map prints `EXPORTS-OK`.
- [ ] Both drivers' suites are green, and the suite count is stated per driver.
- [ ] Both READMEs open by naming their driver and what that driver may do.
- [ ] The user's steering surface is documented, each control paired with the
      fence that bounds it, each pairing proved or measured.
- [ ] One governed turn reports **one** bill, matching the provider's own count.
- [ ] A tuning block exists, every value derived from a measurement or a proved
      bound.
- [ ] The cost comparison is adapter against adapter — same model, same
      endpoint, one arm per adapter — and its result is stated.
- [ ] Every figure in the root README is **SVG**, regenerated by a printed
      command, and `caliber-eval-verify.mjs` exits clean on both sides.
- [ ] Every figure carries a number traceable to measurement JSON; every
      modelled figure says so in its own subtitle.
- [ ] `lake build` is clean; `#print axioms` covers **every** cover file
      including `CaliberFlow`; no `sorry`; no custom axiom.
- [ ] `Axioms.lean` is either fixed or carries a recorded reason for staying
      broken. No stray `.bak` files.
- [ ] Both licences are present, the dual grant is stated once in
      `LICENSING.md`, and no document contradicts it.
- [ ] The Midas Bank easter egg, the three citations, the Symbiose Fragment
      Dedica and the ko-fi link are all in the root README.
- [ ] Both zips build from one tree by profile, each unpacks clean, each carries
      sha256 and byte counts.
- [ ] The workflow produces **two separate Releases**, proven locally first.
- [ ] The protected lane was never touched: `dist-caliber` byte-equal to its
      manifest, and the live-to-repo sync control green in both directions.

---

## What stays open

Listed, not estimated. These are the honest unknowns; everything else closes.

- **Whether the initial prompt was ever in the adapter.** Measured absent now —
  zero hits across 86 sources and 15 built files.
- **What caused the 120–180% cost rise.** The leading candidate is that the two
  lanes run different models; that comparison has never been controlled.
- **Whether every fence value has a user-side answer**, or whether some fences
  are absolute. A fence with no answer is a finding, not a gap to paper over.
- **Whether code-mode sharpens the traffic peak**, which would make shaping more
  necessary rather than less.
- **A fresh `lake build`.** Re-run 2026-11-30: 18 286 jobs, exit 0, after the
  window-ceiling fragment landed in `CaliberActuator`.
- **Live behaviour of the collyrida lane** past the probes in `eval/`.
- **The ko-fi address.** Supplied: **`https://ko-fi.com/saimonokuma`**. It is
  nowhere in the tree today, so the README must add it — never guessed, always
  this exact address.

---

## How every change is made

Lean 4 is driven by the Lean4-agile mode, active in this session: RED → MODEL →
COUNTER → PROVE → PORT-BACK → GREEN → YELLOW → REFACTOR → DUMMY, one fragment
per cycle. It does not need restating.

**Dummies before typecheck.** The `.mjs` dummies are the first instrument, not
the last: they run the implementation directly with no build step and answer
what a typecheck cannot — does the thing run at all. Order: `.mjs` dummy → the
typecheck → the suites → the Lean cycle's own DUMMY light. That is why `demo/`
and `eval/` carry `.mjs` and not `.ts`.

Three facts about this codebase the mode cannot know:

- Natural-number division (`cwnd >> 3`, `Math.floor`) differs from the real ideal
  in exactly the region that matters. `Caliber.lean` models the real;
  `CaliberActuator.lean` models the integer branch. Both are load-bearing.
- `undefined` and `0` are different in the billing path.
- The model has no clock; cooldown-dependent behaviour is proved by test and the
  Lean file says so.

**The proof site is `D:\OPENCODE-SRC\lean-cover`.**

**The live lane is protected.** `refuseless` runs the frozen `dist-caliber`
build and must not move while a session runs through it. Work lands on
`dist-collyrida` and is tried through `cpa-gui`.

**Instrument note, learned the hard way this session:** `ls` returned empty on
three directories that `glob` showed fully populated. Every "this directory is
empty" conclusion must be taken with `glob '**/*'`, never with `ls` alone.

---

## The lock on this plan

`ROADMAP.lock.json` states what this plan claims about the tree and about the
proof site, and `scripts/check-lock.mjs` checks every claim:

```bash
node scripts/check-lock.mjs ROADMAP.lock.json
```

**Paths** that must exist — both trees, every proof file in the mirror, and the
mirror's own `.lake` that must *not* exist — **counts** that must match what is
counted now (the proof site's Lean files, the mirror's, the suites on each
side, the figures as SVG), and **commands** whose output must contain a known
string: the provider driver's exports probe printing `EXPORTS-OK`, both suites
green, the live tree's sync and freeze controls, **the proof site building**
and **the axiom receipt being clean**.

The last two are the standing guarantees: they are true of the *project* and
not only of this document, so they are checked here rather than trusted.

Exit 0 means every claim still holds. Exit 1 names each one that does not.

**This plan is a snapshot of an earlier tree.** It called the provider tree a
shell when it had a body, called the user tree's `eval/svg/` empty when it held
twelve SVGs, and counted 35 audited theorems where the receipt has 33. The lock
is what stops that from happening again: when a lane changes the tree, the
lock fails and this plan is corrected.

The working list's lock is `TODO.lock.json`, checked the same way. The two lock
different claims — this one locks the plan, that one locks the list.

**The checker can fail.** Flip one claim on a copy and watch it fail on that
claim alone:

```bash
node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync("ROADMAP.lock.json","utf8"));j.root=process.cwd();j.paths["README.md"]=false;fs.writeFileSync("ROADMAP.lock.broken.json",JSON.stringify(j,null,2))'
node scripts/check-lock.mjs ROADMAP.lock.broken.json   # expect: FAIL path README.md
```

A copy may name its own root, so a broken copy can be pointed at the real
tree and still fail on exactly the claim that was broken.
