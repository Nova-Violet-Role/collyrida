# Caliber User SDK — the Adapter driver

This is the driver a **user** holds.

Collyrida is one SDK with two drivers over one engine. This one runs inside your
own command line and paces what you send. The other — `../Caliber-Provider-SDK`
— runs on a provider's server and bounds what arrives through it. Both carry
every algorithm, because both ends of a pipe have to be able to move.

**What this driver decides: where inside the window you move.** Which traffic
class a request runs at, which flow it belongs to, which endpoint carries it, how
much of your budget is spent now rather than later, and whether a send happens
at all.

**What it does not decide: the window's edges.** Those belong to the provider.
The one asymmetry between the two drivers is the nesting: the provider's total
bounds the sum, and your distribution happens inside it. A total larger than the
provider allows buys you nothing; inside the total, the distribution is yours.

---

## What you actually hold

Two declarations carry the whole surface. `tin` names a traffic class —
`interactive`, `bulk` or `probe`. `flow` names an identity — your session, your
compaction pass, your title generation. Those two words cascade through the
entire chain: weight, share, rate, bucket drain, deficit, pace, departure slot.

Five operations then act on your behalf without being asked:

| operation | how it already acts for you |
|---|---|
| weight | `tin` selects a class; `fairShare` applies the weight 100 / 50 / 12 to it |
| route | `EndpointPool` demotes a failing endpoint and re-routes without being asked |
| split | `fairShare` divides your rate across your active flows by weight |
| defer | the bucket deficit paces, the flow queue claims the departure slot, `interactive` is exempt |
| law | the per-scope window law opens, sheds, halves and recovers, per flow |

That is why this is not a speed dial. Fast or slow is one axis. The others are
which flow, which class, which endpoint, how much now versus later, and whether
to send at all.

**Your own envelope** is the third thing you hold, and it is what stops you being
a guest in the provider's arithmetic. You declare your own budget, your own
burst, your own patience, and your own class weights; the engine takes the
smaller of yours and the provider's, field by field.

```js
createCaliberProvider({
  name, apiKey,
  envelope: {
    budgetTokensPerMin: 15_000,
    patienceMs: 500,
    weights: { bulk: 300 },
  },
})
```

An envelope can only tighten. A budget above the provider's window changes
nothing — that is the point of it, and it is proved rather than promised:

| theorem | what it says |
|---|---|
| `nest_le_fence` | the nested bound never exceeds the provider's |
| `nest_of_user_exceeds` | an envelope above the fence is ignored entirely |
| `envelope_shares_le_fence` | even after you distribute, the sum cannot pass the fence |
| `patience_never_increases` | a declared patience can only shorten a wait |
| `clamp_nonneg` | a negative weight is a zero weight, never a negative budget |
| `zero_total_no_share` | every class weighted zero yields zero shares, never undefined |
| `declared_shares_le_pool` | declared weights still partition the pool |
| `m2_nonneg` | the running sum of squares is never negative |
| `variance_nonneg` | the sample variance is non-negative, so the deviation is real |

Measured through the public factory, on a stub server billing 604 tokens per
turn (`eval/caliber-envelope-probe.mjs`):

| arm | rate the flow is held to | charged |
|---|---|---|
| no envelope | 3 750 | 604 |
| budget 15 000 | 937 | 604 |
| budget 9 000 000 | 3 750 | 604 |

And with two classes competing on one scope
(`eval/caliber-weights-probe.mjs`), a 19 000-token bulk send:

| declared weights | the bulk flow waits | charged |
|---|---|---|
| default 100 / 50 / 12 | 10 000 ms | 604 |
| `bulk: 300` | **0 ms** | 604 |
| all classes 0 | 10 000 ms | 604 |
| `bulk: -50` | 10 000 ms | 604 |

Weighting bulk up took its wait from ten seconds to none. Declaring every class
zero made it dead but bounded, and a negative weight clamped to zero rather than
becoming a negative budget — both finite, both charged the bill exactly.

---

## Why pacing pays

Most clients respond to a provider's limits the same way: retry, back off after
a failure, and hope. That reacts to loss, so it is always one failure behind.

This reacts to delay instead. It watches the round-trip time of every request,
keeps a floor under it, and shrinks its own sending window when latency says the
link is congested — before the provider's queue overflows, so the refusal
arrives rarely rather than routinely.

The money is not in the tokens that work. It is in the tokens that fail. A paced
request never builds the provider's queue, so it is never refused, so there is
nothing to retry — and a retry re-sends the whole context, which is the largest
single cost in a long session. A steady stream keeps the prompt cache warm, so
the re-sent prefix bills at the cached rate.

You can choose to be slower on purpose and end a long session paying a fraction
of an unpaced one, because you shepherd latency, token flow and consistency, and
the bill follows the shepherding.

---

## The engine underneath

Eleven modules, shared byte-for-byte with the provider driver:

| module | what it carries |
|---|---|
| `yeah.ts` | the congestion law: slow start, YeAH, competing, recovery; Reno and Vegas inside it |
| `cake.ts` | class-weighted fair share 100 / 50 / 12, and the SFQ stride scheduler |
| `codel.ts` | minimum-sojourn pacing with the ingest guard |
| `governor.ts` | one window law, one CoDel tracker and one token bucket per scope, and the settlement |
| `cluster.ts` | the root bucket over many endpoints, and the static split across processes |
| `pool.ts` | failover routing with the demote guard |
| `report.ts`, `metrics.ts` | the view and the metric text |
| `service.ts` | the Effect service that wraps the engine |
| `types.ts` | the class weights, the depths, and the six window values |
| `adapter/` | the seam: `caliberFetch`, `governedModel`, and the provider bindings |

The engine settles each turn against the provider's own count: the request
estimate goes in before the send, the bill comes back after the response, and
only the difference is charged. A settled turn therefore ends charged exactly
what it was billed. Proved in `lean-cover/CaliberGovernor.lean` as
`turn_charge_is_billed`.

---

## Entry points

The loader finds an export whose name starts with `create` and calls it
synchronously with one object:

```js
const mod = await import(importSpec)
const fn = mod[Object.keys(mod).find((key) => key.startsWith("create"))]
const loaded = fn({ name: model.providerID, ...options })
```

| export | what it is |
|---|---|
| `createCaliberProvider` | an `@ai-sdk/openai` provider, governed |
| `createCaliberCompatibleProvider` | an `@ai-sdk/openai-compatible` provider, governed, asking the gateway for its token count |
| `createCaliber` | the general factory, taking any upstream `create*` function or module |
| `caliberFetch` | the fetch seam alone, for a provider you construct yourself |
| `governedModel` | the model seam alone, for an SDK that replaces its own fetch |

Compose under the caller's transport, never replace it: the loader installs its
own fetch before it calls a provider factory, and that is where the chunk,
header and SSE timeouts live.

---

## Two seams, two axes

A governed turn can pass through both seams, and they do different jobs:

- the **fetch seam** sees the endpoint, the real round-trip and the status code,
  so it owns latency: the window, the round-trip, the CoDel signal;
- the **model seam** sees the provider's own token count, so it owns spend.

One turn's tokens belong to exactly one scope. When `createCaliber` attaches
both seams it tells the fetch seam not to charge, because the fetch seam can
never see the bill and a second scope holding a copy would spend the cluster's
shared budget twice.

---

## What is measured

Measured 2026-11-29 in this tree:

- **82 tests passing, 0 failing, across 11 files.**
- **One governed turn is charged exactly what the provider billed**: 604 tokens
  against a bill of 604, and two turns against two bills. Before the accounting
  repair the same turn was charged 622.
- The live copy in `opencode-dev` is byte-identical to this tree's
  `src/caliber/`, checked file by file by a control that fails on drift.

Recorded in `eval/README.md`, with their own commands:

- `@ai-sdk/openai` loses the entire thinking chain — 96 to 192 characters on the
  wire, none delivered, 0 of 6 runs. `@ai-sdk/openai-compatible` and this driver
  carry it whole, 6 of 6, in order.
- Answer text is byte-identical between wire and application in 36 of 36 runs
  across six arms. Shaping degrades nothing.
- Overhead from first delta to first part: 0 ms on every arm.
- The wait lands on the request, never on the bytes: time-to-first-byte moves
  from 3 042 to 7 114 ms as the rate drops, while the inter-chunk gap holds at
  39 to 44 ms.
- Three concurrent streams depart at 3 796, 7 733 and 23 334 ms — a spread of
  19 538 ms, all completing.

---

## What this is NOT verified to do

Stated plainly, because a driver that overstates itself is worse than one that
does not exist.

- **No session-level saving is measured.** A single turn at 240 000 tokens per
  minute cost $0.0001148 against $0.0001364 unpaced, 16 per cent cheaper. That
  is one turn. A whole session with growing context has never been run, so no
  session multiplier appears anywhere in this tree.
- **Your envelope covers three bounds, not six.** Budget, burst and patience are
  yours; the window's other edges — target latency, the CoDel interval, the
  interactive exemption, tool sizing — are still the provider's, and the user
  cannot set them. That is the fence, not an oversight.
- **The five automatic operations are not yet declarable.** Weight, route, split,
  defer and law act for you by default; you cannot yet say what they should do
  when the default is wrong. Lane 4, items 4.3.
- **An abandoned request keeps its slot.** A second request departed 2 563 ms
  where the same request alone departed 963 ms. Latency cost, not correctness,
  one pace deep, and not fixed.
- **A retried turn ends exactly at the bill.** Each attempt paces its
  estimate and a failed attempt forgives it: two prompt-sized estimates of
  400 against a 604 bill charge 604, proved as `forgive_turn` and pinned by
  `test/caliber-forgive.test.ts` and the governed-loop integration test.
  Forgive releases the charge, not the bucket deficit — failed sends used
  the link, so future pacing stays conservative while the token accounting
  is restored.
- **`StrideScheduler` is built and never called**, and `TIN_MAX_DEPTH` is
  declared and never read. Both sit in the tree as refinements that add choice
  to the split and the depth; neither is wired.
- **The 2 000 ms target is now a ceiling, not a target.** Once two samples
  exist the target is derived as three sigmas of measured spread, floored at
  50 ms and capped by the configured value. A single sample still uses the
  configured value, because one sample has no spread to derive from.
- **The guarantees cover the model, not the wire.** The proofs hold over the
  Lean model of the engine; the port-back and the suites carry them to the code.
