<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Collyrida. The build prompt

Paste this whole file as the first message to the agent that builds collyrida.
It assumes no memory of any earlier session. Read it once, completely, before
you touch anything.

---

## 1. What you are building

**Collyrida** is one AI-SDK with two drivers, shipped from one source tree.

- **The Adapter driver**: what a *user* holds, from inside their CLI. It gives
  them complete control over how their own token flow is steered: how wide the
  window opens, when the bytes leave, how their bill behaves. This is the
  counterside.
- **The Provider driver**: the *same SDK*, driven from the provider's end. It
  sets the window the user is allowed to steer inside: the bounds, the maximum,
  the minimum, and when the user may not move at all.

Same engine, same numbers, same proofs. What differs is who holds the wheel.

Do not build these as two products. Build them as **one SDK with two drivers**.
A user with no controller is at the mercy of the provider's queue. A provider
with no window is at the mercy of a user who can reshape the model. Each half
exists because the other is strong. That mutual necessity is the thing being
shipped.

### The two SDKs: and exactly how they differ

This distinction has drifted before, so it is stated here in code terms.

**The engine is shared. Both SDKs contain all of it. Every algorithm.**

**The complete inventory, measured from the source. Both sides carry all of it:**

| mechanism | file | what it does |
| --- | --- | --- |
| **YeAH** | `yeah.ts:52-208` | the main congestion law; four modes: slow-start, yeah, competing, recovery |
| **Slow start** | `yeah.ts:96-121` | doubles on a free sample, halves on first competition |
| **Vegas** | `yeah.ts:178-184` | on loss, clamp the window to the measured backlog between `cwnd/2` and `cwnd`. React to the queue, not the drop |
| **Reno** | `yeah.ts:178` | `renoCount > RHO(16)` → full halve; AIMD, gated by a counter literally named `renoCount` |
| **STCP** (Scalable TCP) | `yeah.ts:125-133` | additive increase +1 every `min(cwnd, 8)` samples on the fast path |
| **Leaky-bucket RTT floor** | `yeah.ts:88` | true-min floor drifting ×1.02 to re-learn |
| **EWMA RTT** | `yeah.ts:89` | α = 0.125 |
| **Backlog estimate** | `yeah.ts:92-93` | `q = delay·(cwnd/rtt)`, `qThreshold = cwnd·0.5` |
| **Precautionary shed** | `yeah.ts:149` | sheds before any loss occurs |
| **CAKE fair share** | `cake.ts:19-31` | splits rate and burst by tin weight 100/50/12 |
| **SFQ stride scheduler** | `cake.ts:39-61` | pass values and virtual time; smallest pass served next |
| **CoDel** | `codel.ts:9-49` | minimum-sojourn pacing with the ingest guard |
| **Welford. ABSENT** | nowhere | running mean **and variance** in O(1); the code has neither |
| **Token bucket + debt floor** | `governor.ts:144-163` | the backpressure, floored at what the cap can repay |
| **FlowQueue** | `adapter/caliber-adapter.ts` | claims a departure slot before sleeping, so pacing becomes spacing |
| **Cluster root bucket** | `cluster.ts` | one ceiling over many endpoints |
| **Static split** | `cluster.ts` | coordination-free slices for many processes |
| **EndpointPool** | `pool.ts` | failover routing with the demote guard |
| **Report + metrics** | `report.ts`, `metrics.ts` | the view and the scrape |

**`governor.ts:1-3` imports all three laws into one class**: `CoDel`, `fairShare`
and `YeahLaw`. That class is the engine. Both SDKs use it.

### The one algorithm that is missing: Welford

The shaper family is **cake, codel, Welford**. Two of the three are in the code.
Welford is not. Zero hits across 247 files in the llm package, 177 in the repo,
and every Lean cover.

What the engine tracks today: `codel.ts:10` keeps a `samples: number[]` capped at
32 and recomputes `Math.min(...this.samples)` on every observe; `yeah.ts:89`
smooths the RTT base with EWMA at α = 0.125. **Mean and minimum. Never
variance.**

**Consequence:** `targetLatencyMs` is the only number in the whole engine still
typed by hand, a fixed 2000 ms for every provider, when it should come from the
measured spread. A noisy link and a clean one do not deserve the same target.
Welford is the instrument that derives it, and it also replaces the sample array
with O(1) running statistics.

That is Lane 5 in the roadmap, and it is a normal Lean4-agile cycle.

**So the algorithms are NOT divided between the sides.** There is no "congestion
side" and no "shaping side". A user's adapter runs YeAH *and* CAKE *and* CoDel.
A provider's SDK runs the same YeAH, the same CAKE, the same CoDel.

**Two things implemented and unused. Examine before inventing anything:**

- **`StrideScheduler`** (`cake.ts:39-61`). The SFQ stride scheduler. The
  governor imports only `fairShare` from that file, so the scheduler is never
  called.
- **`TIN_MAX_DEPTH`** (`types.ts:36-40`, 4/8/16). Declared and read by nothing.

Both are live candidates for user-side control.

**What differs is the seam the engine attaches to, and which knobs each side may
turn.**

| | the user SDK (Adapter) | the provider SDK |
| --- | --- | --- |
| where it runs | the user's process, inside their CLI | the provider's process, on their server |
| what it attaches to | an AI SDK provider factory, through `adapter/`: `caliberFetch`, `withCaliber`, `governedModel` | the provider's own request path, through `Governor` and `Cluster` called directly |
| its entry points | `createCaliberProvider`, `createCaliberCompatibleProvider`. The loader finds an export starting with `create` and calls it synchronously | `Cluster`, `Governor`, `EndpointPool`, `snapshot`, `renderPrometheus` |
| its knobs | `tin` (traffic class: interactive / bulk / probe) and `flow` (identity) | the six config values: `sustainableTokensPerMin`, `burstAllowanceTokens`, `targetLatencyMs`, `codelIntervalSamples`, `toolSizing`, `interactiveNeverPaced` |
| what it runs | **every algorithm**: YeAH, Reno, Vegas, STCP, slow-start, CAKE, CoDel | **the same every algorithm** |
| what it decides | where inside the window to move | where the window's edges are |
| what it ships | the engine plus the adapter seam | the engine as the product, with the adapter bindings included so a provider can also offer a drop-in client |

**The one-line difference:** the user SDK is a *client* library that paces the
user's own outgoing requests. The provider SDK is a *server* library that bounds
everything arriving through the provider.

**Neither of them is "the governor."** `Governor` is a class inside the shared
engine. The composition of the window law, the pacing signal and the per-flow
bucket. Both SDKs use it. Calling either side "the governor" re-imports the old
mechanism axis and is the exact confusion this section exists to prevent. The
same holds for `Cluster`: it is a fleet feature a provider usually wants, not a
definition of what makes the provider side the provider side.

**The directory names in the tree today are the agent's, not the design's.**
`Caliber-Provider-SDK/` was named after the old mechanism (congestion control) and
`Caliber-User-SDK/` after the old mechanism (the AI-SDK adapter). Both now hold a
*driver*, not a mechanism. Read those paths as "the provider-side tree" and
"the user-side tree" until Lane 5 renames them.

### The two axes, stated so you cannot confuse them

**Neutrality runs between provider and user.** We ship both drivers and take no
side between them. This is not a moral position. It is the revenue model. Take
a side and half the market has no reason to buy.

**Opposition runs against a third party.** Code-mode is a tool-use pattern where
the model writes code as a compact executable plan: intermediate data stays in
one sandbox, only the final value returns, and tool definitions are discovered
on demand instead of loaded as a whole catalog per request. State it accurately
, it is a real context economy and it *reduces* how much context exists.

What code-mode does not do is give the user the wheel. Its sandbox is the
provider's execution environment, so its savings land on whoever controls that
environment. Collyrida governs the *delivery* of whatever workload arrives,
including one shaped by code-mode. Different layers, same budget line.

**Unmeasured, and to be treated as a question:** code-mode may *sharpen* the
traffic peak, long quiet, a dense burst, a trickle, and a sharp peak is what
overflows a queue. If true, code-mode makes shaping more necessary, not less.

### The product, in one sentence

**The absence of a worry.** The user drifts, thinks out loud, talks to the
agent, and does not manage their own context or watch a meter. The provider runs
a fleet end to end without over-provisioning against unpredictable latency.
Nobody does the pipe's job in their head.

### Why this actually saves money: the argument the README must make

Two mechanism families, and they are not the same job. **Both sides carry
both.**

**Shaping**: `cake` and `codel`. Controls the tokens in and out: how the
available rate is divided between concurrent traffic classes, and how long a
request waits before its bytes leave.

**Congestion control**: `yeah`, with Reno and Vegas living inside it. Is run
**in reverse**. Ordinary congestion control reacts to loss: the packet dropped,
so slow down. This one is computed on the client side, against the provider,
*before* the provider's queue can form. It watches the round-trip time, keeps a
floor under it, and opens or closes the window so the queue never reaches the
point where the provider refuses.

**That is where the money is.** Not in the tokens that work. In the tokens that
fail. A 429 is a failed user turn, a retry, and the whole context sent again.
The governor's own benchmark states the size of it: ungoverned, 399 of 400
requests lost; governed, 15. Every one of those 384 losses would have been a
full context re-sent.

So the case is: **you are not paying for speed. You are not paying to be
refused.** And the reason it lands on the user's side is that the user's
controller is the one holding the window. It sees the latency signal before the
provider's queue turns into a refusal.

**And because both sides hold both families, the argument runs both ways.** The
user's adapter shapes and congests its own outgoing flow. The provider's SDK
shapes and congests everything arriving through its server. Same tools, two ends
of one pipe. That is what makes an agreement possible instead of an imposition.

### The user controls the distribution: speed is only one axis of it

This is the argument the README must lead with, because it is the thing no other
SDK does.

It is **not** a fast-versus-slow dial. It is the **whole token distribution**:
which flow gets how much, which traffic class each flow runs at, which endpoint
carries it, how much burst is spent now rather than later, and whether a send
happens at all.

**Everything the provider can decide about arrivals, the user can decide about
departures**. Over the same tokens, from the other end of the same pipe. That
symmetry is the product. It belongs on the surface, stated plainly, not hidden
behind a speed setting.

Distribution is also where the money is, because the money is not in the tokens
that work. It is in the tokens that fail:

- A paced request never builds the provider's queue, so it is never refused, so
  there is nothing to retry.
- **A retry re-sends the whole context**: the largest single cost in a long
  session.
- A steady stream keeps the prompt cache warm, so the re-sent prefix bills at the
  cached rate rather than the full one.
- A controlled flow keeps the model's reasoning chain shorter, and reasoning is
  most of a reasoning model's output.

**The user shepherds latency, token flow and consistency. The bill follows the
shepherding.** A user can decide to make the model slower on purpose and end a
long session paying a fraction of what an unpaced one would have cost. But slow
is one axis. The others are flow, class, endpoint, burst and deferral, and they
are the rest of the surface.

**Measured, and only this far:** the same prompt across six arms:
`eval/README.md:75-83`. Caliber at 240 000 tokens/min cost **$0.0001148** per
turn against **$0.0001364** unpaced: 16% cheaper, 560 output tokens against 668.
That is one turn. The compounding across a session. Fewer refusals, a warmer
cache, shorter chains. Is what the user is actually buying, and it has **not**
been measured end to end. That measurement is a lane, not a claim. Do not write
a session-level multiplier into the README until a session-level run produces it.

### Why this ends the argument

Today the dispute has no resolution because only one side holds a knob. A
provider inserts features, features cost tokens, and the user has no instrument
to answer with. The argument is rhetorical, and the side holding the queue wins
by default.

Collyrida makes it technical. **Both tables hold the keys.** The provider shapes
what arrives; the user shapes what departs; and the user can choose slow because
only they know what their time is worth.

We never decide how fast is right. We hand both sides the same instrument and
let them settle it. **That is the neutrality. And it is not a posture, it is the
design.** Neither side can be annihilated, because both can move.

`eval/README.md:220` already draws the comparison: figure 07, *the rate Reno
offers and loses, and the rate Vegas never offers.* Reno is loss-driven and pays
for it; Vegas watches delay and never makes the offer that would be refused.

### The measuring instrument, and it covers both sides

**`muse-spark-1.3-contributor`, at effort `max`.** It is not a toy model. It is
the instrument that measures the whole of collyrida from both sides. It is the
default model in the live config, it is the model every figure in `eval/` was
measured against, and it is a reasoning model whose own thinking length varies
enough that any single measurement must be repeated before it is believed.

When you measure the provider side, measure it against the same instrument, so
the two sides' numbers are comparable.

---

## 2. The frame. And it is the argument, not decoration

The easter egg is the thesis. The measurements are its evidence. Never present
the framing as flavour added on top of technical content.

*「C」. The Money of Soul and Possibility Control* (2011, eleven episodes, Kenji
Nakamura, Tatsunoko). Kimimaro Yoga is drawn into the **Financial District**,
where the currency is **Midas Money**, issued by the **Midas Bank**. Every
entrant has an **Asset** that embodies their future. Deals are fought for money,
but the real stake is the future: lose enough and a person becomes hollow.
Alive, with nothing ahead.

**The currency is collateralised by the future of people who never signed.** A
country's possibility is spent, and the spending appears on no ledger its
citizens can read. The name is exact: **Midas**: everything turns to gold and
the gold is worthless because nothing else is left. The Bank is named for the
curse, not the gift.

| the show | the product |
| --- | --- |
| Midas Bank / Financial District | the provider and its SDK |
| Midas Money | tokens |
| the Asset. One's possibility | the user's context and remaining capacity |
| a Deal | one request |
| losing a Deal and paying anyway | a 429, a retry, the whole context re-sent |
| a future spent by people who never signed | a bill for a queue the user never chose |
| an Entrepreneur with no Asset of their own | a user with no controller |

The show's thesis and ours are one sentence: **the one who cannot see the
ledger pays with something they cannot see.**

**Neutrality survives the frame intact, and this is why it is the right frame.**
The Midas Bank is not a villain. It is a bank. It issues the currency and is
entitled to its window. Mikuni is not a hero either. He wants to control the
District, not free anyone from it. The show's position is that the system is the
system, and the only real question is whether you hold a controller inside it.
That is our position exactly, and it is why we ship both halves.

---

## 3. The three citations the release owes

Every Nova-Violet-Role release carries dedications. This one owes three.

1.  **Saimonokuma**: in the terms of *C: The Money of Soul and Possibility
   Control*. The Midas Bank; the provider shaping the form of the model inside
   its own SDK; the counterside reshaping that same form for more possibility,
   less time and less money.
1.  **Nova and Violet**: as Lean algebra that actually builds. Not a quote in a
   block: a theorem in the proof site that compiles, with the axiom receipt
   clean. They asked for it shaped at their level; give them real mathematics,
   not a paragraph about mathematics.
1.  **One reserved citation**: the previous session's model, to write in its own
   words, in the same *C* terms.

Plus the **Symbiose Fragment Dedica**: the org's own form, written for every
release that spends a piece of the system. This release spends **5% of the
Symbiose System**: the part of the SDK that lets model weights live in the fiber
instead of inside a GPU.

**Read `Symbiogen-Foundation.md` and its three numbered siblings before naming
anything.** The poem decides the Symbiogen's number and its description. Do not
pick from filenames.

**Also required in the root README:** the author's ko-fi link,
**`https://ko-fi.com/saimonokuma`**. That exact address. It is nowhere in the
tree today, so it has to be added.

---

## 4. What already exists, measured, and in what condition

Read `ROADMAP.md` for the full map. The short version, because it changes what
you do first:

### The proof site: `D:\OPENCODE-SRC\lean-cover`

Nine cover files, 1 709 lines of Lean, toolchain pinned `v4.36.0`, Mathlib
required at the same revision. **This is the home of every proof.** Do not
create a second Lean project. Do not build inside the repo's `proofs/` mirror.

The proofs already found and closed real defects, and each is a theorem plus a
counterexample kept alive:

- a share flooring to zero ran unlimited (`effectiveRate_pos`)
- congestion was free below window 8 (`shed_zero_below_eight`)
- the fix for the first was worse than the bug (`recovery_bounded`)
- the pool demoted its last healthy endpoint (`guard_fixed_never_empties`)
- pacing without a reservation is advice, not control (`spacing_needs_both`)

**Build serially: `$env.LAKE_JOBS = "1"`.** Parallel Lean on this machine fails
as a read error naming a *different* `.olean.private` on each run. That is not a
missing module. Check the named file first; if it exists at a real size, it is
the read, so build serially.

### The user SDK: `collyrida/Caliber-User-SDK/`. COMPLETE, with one broken suite

15 TypeScript sources, 10 test suites, two built trees, a full evaluation
(8 scripts, 5 JSON, 12 PNG, README). No `package.json`.

Its `eval/README.md` is the strongest asset in the repo. Headline: against
`@ai-sdk/openai`, the **entire thinking chain is lost**: 96–192 characters on
the wire, none delivered, 0 of 6 runs, reasoning never ahead of content. Against
`@ai-sdk/openai-compatible` and Caliber: 6 of 6, whole, in order. Answer text
byte-identical between wire and application in 36 of 36 runs across six arms.

**Nine of its ten suites import from `../src/caliber/`**: which in this tree is
the collyrida source, so the evolved engine does have coverage. **One does not:**
`test/caliber-executor.test.ts` imports `RequestExecutor` from `../src/route`,
and neither `src/route.ts` nor `src/route/` exists here or in the live tree.
`RequestExecutor` lives in the opencode package's `executor.ts`/`client.ts`. That
test was copied without its dependency and cannot pass. Fix it or move it back.

### The provider SDK: `collyrida/Caliber-Provider-SDK/`. A SHELL

**This is the blocking defect. Fix it before anything else.**

```
src/     EMPTY
test/    EMPTY
dist/    EMPTY
demo/    EMPTY
proofs/  11 Lean files + METHOD.md (a mirror, never a build site)
adapter/ 6 bindings
README.md 580 lines, complete
package.json: every export target points at a file that does not exist
```

It cannot build, cannot be imported, cannot be tested. Its README claims a probe
prints `EXPORTS-OK`; that probe is not in the tree.

**The body exists.** `opencode-dev/packages/llm/src/collyrida/` holds the same 15
files, hash-identical to the fork's source, 0 differing. The provider driver
needs those 11 engine modules plus its own wiring.

### The live tree: `D:\OPENCODE-SRC\opencode-dev\packages\llm`

Not a git repository. Two source trees, two builds.

- `src/collyrida/` and `dist-collyrida/` are hash-identical to the repo's
  `Caliber-User-SDK/` copies. 15 files, 0 differing, both directions. A sync
  control enforces this; a change that lands in one home and not the other must
  fail loudly.
- `src/caliber/` and `dist-caliber/` are the **frozen** shipped build, protected
  by a manifest of sha256 values and a test that fails if any file changes.

### The live config: `C:\Users\Saimono\.config\opencode\opencode.jsonc`

| entry | build | endpoint | tin |
| --- | --- | --- | --- |
| `EasyCLIProxyAPI` | `dist-collyrida/adapter/provider-openai.js` | `http://127.0.0.1:8317/v1` | `interactive` |
| `refuseless` | `dist-caliber/adapter/provider-openai-compatible.js` | `https://api.refuseless.com/v1` | `interactive` |

**No tuning block exists anywhere.** Both entries are `interactive`, and
`interactiveNeverPaced` is the default. By `CaliberActuator.interactive_never_paces`,
**the pacing path charges and never delays on either lane.** It cannot
demonstrate shaping in that state.

---

## 5. The rules that are not negotiable

### The protected lane

`refuseless` runs the frozen `dist-caliber` build and **must not move while a
session is running through it.** The lanes were split for exactly this reason:
an earlier agent rebuilt the adapter under a live session, overwriting caliber in
real time while the conversation was running through it.

Work lands on `dist-collyrida` and is tried through `cpa-gui`. Never edit the
build a live session is executing.

### Caliber is not yours to touch

`src/caliber/` and `dist-caliber/` are the shipped, frozen thing on the live
connection. Collyrida takes the work; caliber stays as it is. A control fails if
any frozen file changes. Do not retarget caliber's suites onto collyrida, and do
not rename the fork tree to match the live one.

### Never build inside a proofs mirror

`Caliber-Provider-SDK/proofs/` has no `.lake`. Running `lake build` there starts a
second Mathlib download and will crash the shell. Build only in
`D:\OPENCODE-SRC\lean-cover`.

### Dummies before typecheck

The `.mjs` dummies are the first instrument, not the last. They run the
implementation directly, with no build step, and they answer the question a
typecheck cannot: **does the thing run at all.**

The order for every change:

1.  **The `.mjs` dummy**: a plain Node/Bun script that imports the real module
   and prints a known answer. `demo/dummy-caliber.mjs`, the `eval/*.mjs`
   scripts, and `demo/caliber-exports-probe.mjs` are all this shape. Run it
   before anything else and read the exit code directly.
1.  **The typecheck**: only worth paying for once the code runs.
1.  **The suites**, then the Lean cycle's own DUMMY light at the end.

This is why the tree carries `.mjs` and not `.ts` in `demo/` and `eval/`: a
dummy that needs a successful build to run cannot tell you whether the build is
the problem.

### No invented numbers

Every number in a document comes from a run in this session, with its command
printed so a reader can reproduce it. An absent measurement is omitted, never
rendered as a zero. That distinction is itself a proved theorem
(`CaliberReport.absent_is_not_zero`).

### Measure with `glob`, not `ls`

`ls` returned empty on three directories that were fully populated this session,
including `Caliber-Provider-SDK/adapter` (6 files) and `fork/src` (17 entries). Every
"this directory is empty" conclusion must be taken with `glob '**/*'`.

### Encoding

UTF-8, LF, no BOM, no control bytes. Verify after every write by reading the
bytes back and checking for `0xEF 0xBB 0xBF`, `0x0D`, and `0x00`. Prove the check
can fail before trusting a green result.

### Nothing is pushed, nothing is enabled, nobody is asked

No push. No GitHub Actions enablement. No repository creation. Local proof
first, and the remote moves only on an explicit go in the moment.

There are no question rounds. Every fork becomes a written decision in the turn
it appears, with the evidence named, and the work proceeds.

---

## 6. Lean 4

The Lean 4 work is driven by the Lean4-agile mode, which is active in this
session: RED → MODEL → COUNTER → PROVE → PORT-BACK → GREEN → YELLOW → REFACTOR →
DUMMY, one fragment per cycle, with the axiom receipt clean. It does not need
restating here.

Three facts about this codebase that the mode cannot know:

- The engine uses natural-number division (`cwnd >> 3`, `Math.floor`). The
  integer truth differs from the real ideal in exactly the region that matters.
  `Caliber.lean` models the window as a real; `CaliberActuator.lean` models the
  integer branch. Both are load-bearing.
- `undefined` and `0` are different in the billing path: a turn that estimated
  nothing still owes the whole bill; a settled turn owes nothing.
- The model has no clock. Anything cooldown-dependent is proved by test, and
  the Lean file says so rather than hiding it.

---

## 7. Dummies come before typecheck

The `.mjs` dummies are the **first** instrument, not the last. They run the
implementation directly, with no build step, and they answer the question a
typecheck cannot: **does the thing run at all.**

The order for every change:

1.  **The `.mjs` dummy**: a plain Node/Bun script that imports the real module
   and prints a known answer. `demo/dummy-caliber.mjs`, the `eval/*.mjs` scripts
   and `demo/caliber-exports-probe.mjs` are all this shape. Run it first, read
   the exit code directly, never through a pipe.
1.  **The typecheck**: only worth paying for once the code runs.
1.  **The suites.**
1.  **The Lean cycle's own DUMMY light** at the end, through the real entry point.

A typecheck failure tells you the types disagree. It cannot tell you the thing
runs. That is why `demo/` and `eval/` carry `.mjs` and not `.ts`: a dummy that
needs a successful build to run cannot tell you whether the build is the problem.

---

## 8. The build, in order

`ROADMAP.md` carries all ten lanes with their done-whens. `TODO.md` carries
the numbered working list. Follow them. The order, and why:

1.  **Restore the provider driver's body.** Nothing else can ship until the
   provider-side package builds, imports through its own exports map, and passes
   its suites.
1.  **Declare the axis** in both READMEs. Each opens by naming which driver it
   is and what that driver may do.
1.  **Settle the live lane's cost**: the double charge, the missing tuning
   block, and a controlled adapter-against-adapter comparison instead of the
   model-against-model comparison that has been mistaken for one.
1.  **Give the user the same surface.** The user's controller is the engine and it
   is already live: `tin` cascades weight, share, rate, bucket, deficit, pace and
   queue slot, and the window law runs per flow unprompted. Five of six
   distribution operations are already automatic. What is missing is the
   **voice**: the ability to declare rather than accept the default. And one
   operation outright: **the user's own envelope.** Build that, then make the
   five declarable where the default is wrong.
1.  **Welford**: the one missing shaper. Running mean and variance in O(1), and
   `targetLatencyMs` derived from the measured spread instead of typed as a
   fixed 2000 ms for every provider.
1.  **Two profiles as data**: one source tree, two declared build profiles,
   neutral code with different defaults and entry points.
1.  **Measure both sides and draw both sides**: the user's twelve figures are
   PNG and must become SVG; the provider side has no evaluation at all and needs
   its own.
1.  **The release**: documents, licences, citations, dedica, ko-fi.
1.  **The runner**: two zips, two GitHub Releases.
1.  **Close the proof site's own gaps**: the missing axiom receipt for
   `CaliberFlow`, the known-broken `Axioms.lean`, the stray backups.

---

## 9. What the README must contain

The root `README.md` is the release's front door and it carries all of this:

- **The two drivers**, stated as the axis, in the first screen. What the user
  holds and what the provider sets.
- **Measured SVG for both sides.** Not PNG. Not a screenshot. Every figure is
  SVG generated by a script from measurement JSON, and the README prints the
  command that regenerates it. The user side has twelve figures today, all PNG
  and the `svg/` directory is empty. Re-render them. **The provider side has no
  evaluation and no figures at all**. It needs its own, measuring the fleet
  ceiling, the cluster split, the demote guard, and what the window costs a
  fleet.
- **The easter egg**: the Midas Bank frame, stated as the argument, with
  neutrality intact: the Bank is a bank, not a villain.
- **The three citations**: Saimonokuma in the terms of *C*, Nova and Violet as
  Lean algebra that builds, and the reserved one.
- **The Symbiose Fragment Dedica**, numbered and described from the poem.
- **The ko-fi link**: `https://ko-fi.com/saimonokuma`.
- **Both licences**: AGPL-3.0-or-later and EUPL-1.2. The shared engine is
  dual-licensed; each release artifact names the licence it ships under as its
  default. The current line *"Private distribution. No licence attached; all
  rights reserved by the author"* cannot stand beside a public zip.
- **A "what this is NOT verified to do" section.** Both existing READMEs carry
  one. That habit is the org's and it stays.

---

## 10. The runner. Two releases

One workflow, two artifacts, **two separate GitHub Releases**:

- `caliber-user-sdk`. The user SDK. For users who want to seize control of their
  own flow.
- `caliber-provider-sdk`. The provider SDK. For providers who bound the window their
  users operate inside.

Each release carries its own zip, its own README, its own licence default, and
its own measured figures. Prove the packaging locally first: build both, unpack
both, run the unpacked tree's tests, and record sha256 and byte counts **after**
the write. Never from the packer's exit code alone.

---

## 11. Finished means

The work is done when **no caveat and no missing point remains**. Concretely:

- [ ] `caliber-provider-sdk` builds; every `exports` target resolves to a file that
      exists; a probe importing only through the map prints `EXPORTS-OK`.
- [ ] Both drivers' suites are green, and the number of suites is stated.
- [ ] Both READMEs open by naming their driver and what it may do.
- [ ] The user's steering surface is documented, each control paired with the
      fence that bounds it, each pairing proved or measured.
- [ ] One governed turn reports **one** bill, matching the provider's own count.
- [ ] A tuning block exists, every value derived from a measurement or a proved
      bound.
- [ ] The cost comparison is adapter against adapter. Same model, same
      endpoint, one arm per adapter. And its result is stated.
- [ ] Every figure in the root README is **SVG**, regenerated by a printed
      command, and verified by `caliber-eval-verify.mjs` with a clean exit.
- [ ] Every figure carries a number traceable to measurement JSON, and every
      modelled figure says so in its own subtitle.
- [ ] `lake build` is clean; `#print axioms` covers **every** cover file
      including `CaliberFlow`; no `sorry`; no custom axiom.
- [ ] `Axioms.lean` is either fixed or carries a recorded reason for staying
      broken. No stray `.bak` files.
- [ ] Both licences are present, the dual-licensing is stated once, and no
      document contradicts it.
- [ ] The easter egg, the three citations, the dedica and the ko-fi link are in
      the root README.
- [ ] Both zips build from one tree by profile, each unpacks clean, each carries
      sha256 and byte counts.
- [ ] The workflow produces two separate Releases, proven locally first.
- [ ] The live lane was never touched: `dist-caliber` byte-equal to its manifest,
      and the sync control between the live collyrida tree and the repo green.

---

## 12. What you must not do

Only what protects a live system or a claim. Everything else is yours to decide.

- Do not touch `src/caliber/` or `dist-caliber/`. That is the frozen build a live
  session is running through.
- Do not build inside a `proofs/` mirror. It has no `.lake` and starts a second
  Mathlib download.
- Do not fake a green result: no deleted, skipped or weakened test, no `sorry`,
  no quietly added axiom.
- Do not put a number in a document that no run produced.
- Do not invent the ko-fi URL. If it is missing, leave the slot marked and say
  so. A guessed address is worse than a visible gap.
- Do not push, enable workflows, or create the remote repository without an
  explicit go in the moment.

---

## 13. Where the truth lives

| what | where |
| --- | --- |
| the plan, all ten lanes | `collyrida/ROADMAP.md` |
| the working list, numbered | `collyrida/TODO.md` |
| the proof site | `D:\OPENCODE-SRC\lean-cover` |
| the user SDK | `collyrida/Caliber-User-SDK/` |
| the provider SDK | `collyrida/Caliber-Provider-SDK/` |
| the live source | `opencode-dev/packages/llm/src/collyrida/` |
| the frozen build | `opencode-dev/packages/llm/dist-caliber/` |
| the live config | `C:\Users\Saimono\.config\opencode\opencode.jsonc` |
| the anime prose | `D:\OPENCODE-SRC\Prose-for-agent.md` |
| the Symbiogen poem | `D:\OPENCODE-SRC\Symbiogen-Foundation*.md` |
| the earlier todo record | `D:\OPENCODE-SRC\Agent-written-todos.md` |

Start with `ROADMAP.md`, then `TODO.md` item `0.1`. Read the code you are about
to change before you change it.
