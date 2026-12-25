<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# The two drivers

Collyrida is one SDK with two drivers, shipped from one source tree.

- **The Adapter driver** is what a user holds, from inside their own command
  line. It gives them control over how their own token flow is steered: how wide
  the sending window opens, when the bytes leave, how their bill behaves.
- **The Provider driver** is the same SDK driven from the provider's end. It
  sets the window the user is allowed to steer inside: the bounds, the maximum,
  the minimum, and the conditions under which the user may not move at all.

Same engine, same numbers, same proofs. What differs is who holds the wheel.

The names, so the rest of the tree reads plainly: **Collyrida** is the
whole work, this repository, both drivers, the proofs and the
measurement around them. **Caliber** is the engine's family name: the
shared `src/caliber/` modules, the two packages
(`caliber-user-sdk`, `caliber-provider-sdk` on JSR under
`@nova-violet-role`), and the adapter seam are all Caliber. When a
document says "the Adapter driver" it means the user SDK; "the
Provider driver" is the provider SDK; file and package names use
`user`/`provider` for the same distinction.

Neither is a product standing alone. A user with no controller is at the mercy
of the provider's queue. A provider with no window is at the mercy of a user who
can reshape the model. Each half exists because the other is strong, and that
mutual necessity is the thing being shipped.

---

## The engine is shared, and that is measurable

Both SDKs contain every algorithm. Neither side holds a private half.

This is not a claim about intent, it is a check that runs. Measured
2026-12-22: all fourteen top-level engine modules, plus the thirteen
subdirectories the merge added, are byte-identical between
`Caliber-User-SDK/src/caliber/` and `Caliber-Provider-SDK/src/caliber/`. The
same sha256 for the same file, held by the green profiles and live-sync
suites.

| mechanism | file | what it decides |
|---|---|---|
| YeAH | `yeah.ts` | how wide the sending window is, 1 to 16 |
| Slow start | `yeah.ts` | doubles on a free sample, halves on first competition |
| Vegas | `yeah.ts` | on loss, clamps the window to the measured backlog |
| Reno | `yeah.ts` | full halve after `renoCount` passes `RHO` = 16 |
| Scalable TCP | `yeah.ts` | additive increase on the fast path |
| Round-trip floor | `yeah.ts` | true-minimum floor drifting ×1.02 to re-learn |
| Round-trip smoothing | `yeah.ts` | EWMA at alpha 0.125 |
| Backlog estimate | `yeah.ts` | `q = delay × (cwnd / rtt)` against `qThreshold` |
| CAKE fair share | `cake.ts` | splits rate and burst by class weight 100 / 50 / 12 |
| SFQ stride scheduler | `cake.ts` | pass values and virtual time |
| Welford | `welford.ts` | running mean and variance in constant memory |
| CoDel | `codel.ts` | minimum-sojourn pacing with the ingest guard |
| Token bucket and debt floor | `governor.ts` | the backpressure, floored at what the pace cap can repay |
| Flow queue | `adapter/caliber-adapter.ts` | claims a departure slot before sleeping |
| Cluster root bucket | `cluster.ts` | one ceiling over many endpoints |
| Static split | `cluster.ts` | coordination-free slices across processes |
| Endpoint pool | `pool.ts` | failover routing with the demote guard |
| Report and scrape | `report.ts`, `metrics.ts` | the view and the metric text |

`governor.ts` imports `CoDel`, `fairShare` and `YeahLaw` into one class. That
class is the engine. Both drivers use it.

**`Governor` is not the name of the provider side.** It is a class inside the
shared engine, and calling either driver "the governor" re-imports a distinction
that is not the design. The same holds for `Cluster`: a fleet feature a provider
usually wants, not a definition of what makes the provider side the provider
side.

---

## What actually differs

Two things, and only two: the seam the engine attaches to, and which knobs each
driver may turn.

| | the Adapter driver | the Provider driver |
|---|---|---|
| where it runs | the user's process, inside their command line | the provider's process, on their server |
| what it attaches to | an AI SDK provider factory: `createCaliberProvider`, `createCaliberCompatibleProvider`, `caliberFetch`, `governedModel` | the request path directly: `Cluster`, `Governor`, `EndpointPool`, `snapshot`, `renderPrometheus` |
| what it decides | where inside the window to move | where the window's edges are |
| what it may change | traffic class, flow identity, endpoint, burst, deferral | the six window values |
| what it must not change | the window's edges | the distribution inside the window |

The engine is one instrument. The seam decides which end of the pipe it is
pointed at.

---

## The wheel and the fence

The user holds the wheel; the provider sets the fence. Stated as code:

**The wheel**: `tin` declares a traffic class, `flow` declares an identity, and
those two words cascade through the whole chain: weight, share, rate, bucket
drain, deficit, pace, departure slot. Five operations then act for the user
whether or not they think about them:

| operation | how it acts unprompted |
|---|---|
| weight | `tin` selects the class; `fairShare` applies 100 / 50 / 12 to it |
| route | `EndpointPool` demotes a failing endpoint and re-routes |
| split | `fairShare` divides the rate across the user's active flows by weight |
| defer | the bucket deficit paces, the flow queue claims the slot, `interactive` exempts |
| law | the per-scope window law opens, sheds, halves and recovers, per flow |

**The fence**: seven values, each an edge rather than a setting:

| value | the edge it sets | default |
|---|---|---|
| `sustainableTokensPerMin` | the rate a scope may spend | 60 000 |
| `burstAllowanceTokens` | how much may arrive at once | 20 000 |
| `targetLatencyMs` | the excess over the measured floor that counts as queueing | 2 000 |
| `codelSigmaMultiple` | the sigmas of spread the CoDel target allows | 3 |
| `maxWindow` | the widest the congestion window may open | 16 |
| `toolSizing` | whether tool results are sized | false |
| `interactiveNeverPaced` | the human-turn exemption | true |

**The nesting rule, and it is the only asymmetry:** the provider's total bounds
the sum, and the user's distribution happens inside it. A user who sets a larger
total than the provider allows gains nothing. Inside the total, the user's
freedom is complete. A distribution, not a tightened copy of the provider's
numbers.

**The user's own envelope** is how that nesting becomes something a user can
declare rather than something done to them. Three bounds, each nested inside its
counterpart in the fence:

| the user declares | nested inside | what it does |
|---|---|---|
| `budgetTokensPerMin` | `sustainableTokensPerMin` | the user's own ceiling on spend |
| `burstAllowanceTokens` | `burstAllowanceTokens` | the user's own ceiling on a burst |
| `patienceMs` | the engine's 10 000 ms hard cap | the longest the user will wait |

An envelope can only tighten, and that is proved rather than promised:

| theorem | what it says |
|---|---|
| `nest_le_fence` | the nested bound never exceeds the fence |
| `nest_of_user_exceeds` | an envelope above the fence is ignored entirely |
| `nest_nest` | two envelopes in sequence are the tighter one, never their sum |
| `envelope_shares_le_fence` | the partition law reused at the nested pool, still bounded by the fence |
| `patience_never_increases` | a declared patience can only shorten a wait |

This is the one place the two drivers are not symmetric, and it is by design: the
fence is absolute, and the envelope is the user's own hand inside it. A user
cannot gain at the provider's back, and a provider cannot spend the user's
patience for them.

---

## Why neither half sells alone

**Without a user-side controller** the user is a guest in the provider's
arithmetic. Every decision about their own traffic is made for them: which
request waits, which class it runs at, how much of their budget is spent now.
Their only instrument is to retry after a refusal, which is always one failure
behind and re-sends the whole context.

**Without a provider-side window** the provider is at the mercy of a user who
can reshape the model. A thousand clients each believing they may spend the full
rate is the `N × budget` error one level up from the flow queue. When the queue
forms, the refusal that comes back is a failed turn, a retry, and a context
re-sent. And the cost lands on whoever's context was largest, which is the last
thing a user should be punished for.

**Together** they settle the argument by instrument rather than by rhetoric.
Today only one side holds a knob: a provider inserts features, features cost
tokens, and the user has nothing to answer with. Collyrida hands both sides the
same instrument and lets them settle it. That is the neutrality. Not a posture,
the design. Neither side can be annihilated, because both can move.

The two drivers hold their controllers sideways: the same instrument, the same
numbers, from opposite ends of one pipe. Neither can gain at the other's back,
because neither has an operation the other lacks.

---

## What is measured, and what is not

Read this before quoting anything above.

**Measured on 2026-12-25, in this repository:**

- The fourteen top-level engine modules, plus the thirteen subdirectories the
  merge added, are identical between the two SDKs apart from licence
  headers (the provider copy carries them inline; diff measured 2026-12-25).
- The Adapter driver's suites: 810 passing, 0 failing, across 42 files.
- The Provider driver's suites: 128 passing, 0 failing, across 14 files, with
  its build exiting clean and its exports probe printing `EXPORTS-OK`.
- The live demo, both phases (2026-12-25): `DUMMY-TOY-OK faculties=8`
  without a key, and `DUMMY-LIVE-OK turns=2 bill-matched chain-whole`
  with one (two governed turns billed 697 and 1745 and charged to the
  token; `bun demo/live-collyrida.mjs` in `Caliber-User-SDK/`). The
  live arms of the figure set (integrity, adapters, session) ran the
  same day against muse-spark-1.3-contributor; figures 09-12 below
  are rendered from those runs.
- One governed turn is charged exactly what the provider billed: 604 tokens
  against a bill of 604. Before the accounting repair it was 622.
- A declared envelope tightens and one above the fence does not: through the
  public factory, on a stub server billing 604, the flow rate moved 3 750 → 937
  for a 15 000 budget and stayed 3 750 for a 9 000 000 one, with every arm still
  charged exactly 604 (`eval/caliber-envelope-probe.mjs`).
- The proof site builds under Lean 4.36.0 with Lake 5.0.0; its axiom receipt
  was last measured 2026-12-25 at 556 prints over 38 roots. No `sorry`, no
  custom axiom (R-4 recovery theorems; full build green, 18336 jobs).
  Re-run `lake build` with the receipt scripts before quoting the base.

**Recorded elsewhere in the tree, not re-measured here:** the evaluation figures
in `Caliber-User-SDK/eval/README.md`. The whole thinking chain lost by one
upstream SDK in 0 of 2 runs and carried whole in 2 of 2 by the compatible path,
answer text byte-identical in 12 of 12 runs, zero SDK overhead from first delta
to first part, and time-to-first-byte flat at 2 666–3 091 ms across rates (the
November gradient not reproduced) while the inter-chunk gap holds at 48 to
51.5 ms. Those are the user driver's own measurements and they stand in that
file with their commands.

**Measured since, Dec 22:** the whole session with growing context now stands
in `eval-session.json`. Five turns bill 1.016x governed over raw, no saving
and no premium. And the provider side carries seven figures of its own
(`Caliber-Provider-SDK/eval/README.md`). The single-turn and session numbers
agree; the multiplier may be printed.

**Built since 2026-11-30:** the five automatic operations are declarable. Lane
4 closed through item 4.8, and twelve presets across three families carry the
common declarations (`profiles/caliber-user-sdk.profile.json`, measured in
`eval/caliber-presets-probe.mjs`).
