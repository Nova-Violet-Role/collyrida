# Collyrida — the provider driver

The server half of one SDK. Collyrida ships two drivers over one engine: this
one bounds what arrives through your provider, and the other paces what a user
sends. Both halves carry every algorithm — the congestion law, the fair share,
the CoDel signal — because both ends of a pipe have to be able to move.

**What this driver decides: the window.** Its six tuning values are the
window's edges, and they are yours to set:

| value | the edge it sets |
|---|---|
| `sustainableTokensPerMin` | the rate the fleet may spend |
| `burstAllowanceTokens` | how much may arrive at once |
| `targetLatencyMs` | the excess above the measured floor that counts as queueing |
| `codelIntervalSamples` | how many readings the floor and the spread are measured over |
| `toolSizing` | whether tool results are sized |
| `interactiveNeverPaced` | the human-turn exemption |

**What it does not decide: where inside the window anyone moves.** Which traffic
class a flow runs at, which flow it belongs to, when its bytes leave — that is
the user's side, and the user's controller is the same instrument pointed at the
other end of the same pipe. The one asymmetry is the nesting: your total bounds
the sum, and the user's distribution happens inside it. A user who sets a larger
total than you allow gains nothing.

Your clients will rate-limit each other. A thousand of them, each believing it
may spend the full rate, is the `N × budget` error one level up from the flow
queue — and when the queue does form, the 429 that comes back is a failed turn,
a retry, and a whole context re-sent. The cost lands on whoever's context was
largest, which is the last thing a user should be punished for.

This is delay-driven, not loss-driven. It watches the round-trip time of every
request, paces *before* the queue overflows, and shrinks its own sending window
when latency says the link is congested — so the 429 arrives rarely rather than
routinely. Most clients respond the same way: retry, back off on failure, and
hope. That is always one failure behind.

It is a faithful port of published algorithms, composed:

| layer | what it decides | source |
|---|---|---|
| **YeAH** | how wide the sending window is, 1..16 | delay-based congestion control with a leaky-bucket RTT floor; Reno and Vegas live inside it |
| **CAKE** | how the available rate is split between concurrent flows | tin-weighted fair share (interactive 100 / bulk 50 / probe 12) and the SFQ stride scheduler |
| **CoDel** | whether to wait, and how long | minimum-sojourn tracking over the measured window |

Around them: a fleet ceiling over many endpoints (`Cluster`), failover routing
that never demotes its last healthy endpoint (`EndpointPool`), and a view an
operator can trust (`snapshot`, `renderPrometheus`).

What it deliberately does **not** do: it never touches your output-token cap,
your reasoning effort, or your model choice. It only delays. The window is a
flow multiplier, never a ceiling on the answer.

---

## Two ways to use it

### Level 1 — drop-in provider (the one you probably want)

Pass your existing factory through the binding. Nothing else about your code
changes.

```ts
import { create[OI] } from "@ai-sdk/openai"
import { caliberProvider } from "caliber-provider-sdk/adapter/openai"
import { Caliber } from "caliber-provider-sdk"
import { Effect, Layer } from "effect"

const caliber = Effect.runSync(
  Effect.provide(Caliber.Service, Caliber.layerWith({ enabled: true }))
)

const openai = caliberProvider(
  create[OI],
  { apiKey: process.env.OPENAI_API_KEY },
  { tin: "interactive" },
  caliber,
)

// from here it is the SDK you already know
const model = openai.chat("gpt-4o")
```

The same shape for a compatible gateway — this is where it earns its keep in a
multi-server deployment, because **each endpoint is its own scope**, so a slow
server cannot spend the budget of a fast one:

```ts
import { create[OI]Compatible } from "@ai-sdk/openai-compatible"
import { caliberCompatibleProvider } from "caliber-provider-sdk/adapter/openai-compatible"

const gateway = caliberCompatibleProvider(
  create[OI]Compatible,
  {
    name: "eu-1",
    baseURL: "https://eu-1.example.com/v1",
    apiKey: process.env.GATEWAY_KEY,
  },
  { tin: "bulk" },
  caliber,
)
```

A caller who already passes their own `fetch` keeps it: the governor composes
underneath, so your instrumentation still runs.

### Level 2 — the bare seam

If you are writing your own SDK, or you already hold a provider instance, use the
adapter directly. It imports no AI SDK at all.

```ts
import { caliberFetch, governedModel, withCaliber } from "caliber-provider-sdk/adapter"

// a) wrap any fetch
const myFetch = caliberFetch(globalThis.fetch, caliber)

// b) wrap any provider factory, with tin/flow defaulted for you
const myProvider = withCaliber(myFactory, mySettings, { tin: "interactive", flow: "tenant-7" }, caliber)

// c) wrap a model whose SDK replaces its own fetch
const myModel = governedModel(model, caliber, { tin: "bulk" })
```

---

## Building your own SDK on it

The seam is three steps and no dependencies. This is the whole integration:

```ts
import { caliberFetch } from "caliber-provider-sdk/adapter"
import { TIN_HEADER, FLOW_HEADER } from "caliber-provider-sdk/adapter"

export function createMyProvider(settings: { baseURL: string; apiKey: string; fetch?: typeof fetch }) {
  // 1. compose the governed fetch under whatever the caller gave you
  const send = caliberFetch(settings.fetch ?? globalThis.fetch, caliber)

  return {
    async chat(messages: Message[], options: { flow?: string; tin?: Tin } = {}) {
      // 2. declare the traffic class and the flow identity as headers.
      //    The governor reads and removes them; your upstream never sees them.
      const headers = {
        Authorization: `Bearer ${settings.apiKey}`,
        [TIN_HEADER]: options.tin ?? "interactive",
        [FLOW_HEADER]: options.flow ?? "default",
      }

      // 3. send. Pacing, RTT observation and loss reporting happen inside.
      return send(`${settings.baseURL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ messages }),
      })
    },
  }
}
```

That is the entire contract. Three things to get right:

**`tin`** — the traffic class. `interactive` is a human waiting and is never
delayed. `bulk` is background work (summaries, titles, embeddings) and absorbs
the waiting. `probe` is small and low priority. If you do not know, use `bulk`:
a bulk request may be delayed, an interactive one may not. Getting this backwards
is the only way to make the governor feel broken.

**`flow`** — the identity that shares are split across. Use a session id, a
tenant id, or a queue name. Concurrent flows on one endpoint **divide** the rate
by weight; they never multiply it. One flow with no identity is fine; it simply
gets the whole endpoint.

**`scope`** — derived automatically from the request URL (origin + path). You do
not set it. Two endpoints are two scopes with independent windows, which is the
property that makes multi-server deployments behave.

### Tuning

```ts
Caliber.layerWith({
  enabled: true,
  sustainableTokensPerMin: 60_000,  // your observed safe throughput per endpoint
  burstAllowanceTokens: 20_000,     // how much may arrive at once
  targetLatencyMs: 2_000,           // CoDel: excess above (min RTT + this) is queuing
  codelIntervalSamples: 32,         // window over which the minimum RTT is tracked
  toolSizing: false,
  interactiveNeverPaced: true,      // the human-turn exemption
})
```

Set `sustainableTokensPerMin` from measurement, not from the provider's published
limit. The published limit is what triggers the 429; you want to sit below it.

---

## The invariants, and where they are proved

Every claim below is a theorem in `proofs/`. Axiom base for all of them:
`propext`, `Classical.choice`, `Quot.sound`. No `sorry`, no custom axioms.

### The window never leaves [1, 16] — the no-restraint guarantee

`Caliber.window_bound_all` covers all six transitions (slow-start double,
slow-start halve, fast grow, precautionary shed, full loss halve, gentle loss
clamp). The window is a flow multiplier; nothing in this file can widen your
output cap.

### The pace is non-negative, capped, and zero exactly when there is nothing to wait for

`Caliber.codel_pace_nonneg`, `Caliber.codel_pace_cap`,
`Caliber.codel_pace_zero_iff_lt_one`.

### A flow never takes more than its share, and shares never sum past the pool

`CaliberActuator.rateFor_le`, `CaliberActuator.rateFor_full`, and the partition
law `CaliberGovernor.share_sum_le_pool`: for any weight list summing to the total,
the shares sum to at most the pool. **Concurrency divides the rate; it never
multiplies it.** That is the theorem behind "a compaction burst cannot starve the
human turn".

### The debt is bounded, so a throttled flow always recovers

`CaliberGovernor.deficit_le_cap`, `CaliberGovernor.settle_ge_floor`,
`CaliberGovernor.recovery_bounded`.

The token bucket is allowed to go negative — that negative balance *is* the
backpressure. What must not happen is for it to go arbitrarily negative, because
a debt the rate can never repay holds the flow at the pace cap forever. The
balance is therefore floored at exactly what the cap can repay,
`-(MAX_PACE_MS × rate)`, which makes the state bound and the output bound agree:
`deficit ≤ cap` follows from the state rather than from a `min()` in the return
path.

### The composed delay is the larger of its two signals, capped

`CaliberGovernor.paceDelay_le_cap`, `paceDelay_ge_left`, `paceDelay_ge_right`.
Neither the CoDel signal nor the bucket deficit is ever silently dropped.

### The interactive exemption charges without delaying

`CaliberActuator.interactive_never_paces` — an exempt send never waits, whatever
the codel and the debt say. It still drains the bucket, because the provider
bills the request either way.

---

## Multi-server: one ceiling over many endpoints

This is the section for a provider running a fleet, not an application calling one
endpoint.

A `Governor` keeps a bucket per scope — one per endpoint. That is correct for a
single endpoint and wrong for a fleet, because **N endpoints each believe they may
spend the full sustainable rate**. The total becomes `N × budget`: the same
multiplication error the flow queue fixed one level down, one level up.

`Cluster` adds a **root bucket** that every endpoint charges:

```ts
import { Cluster } from "caliber-provider-sdk"

const cluster = new Cluster({
  sustainableTokensPerMin: 60_000,   // the FLEET budget, not per endpoint
  burstAllowanceTokens: 20_000,
  targetLatencyMs: 2_000,
  codelIntervalSamples: 32,
  toolSizing: false,
  interactiveNeverPaced: true,
})

// every endpoint goes through the same cluster
cluster.delayMs("https://eu-1.example.com/v1", "interactive", tokens, "tenant-7")
cluster.delayMs("https://us-1.example.com/v1", "bulk", tokens, "tenant-7")
```

Each scope keeps its own window and its own flow shares; the root decides when the
**fleet** has spent the budget. The delay a scope observes is the larger of its own
deficit and the root's, capped — so no scope can leave while the root says wait.

Measured: two endpoints each sending 8 000 tokens against a 10 000-token burst —
the first is not delayed, the second is, because it inherits the first's debt on the
root. Without the root, both would have been free.

Two theorems in `proofs/CaliberCluster.lean`:

- **`cluster_delay_ge_root`** — the root's verdict is never dropped. A scope cannot
  leave while the fleet is in debt. This is what makes the ceiling real.
- **`cluster_delay_le`** — the composed delay is still capped, so a deep fleet debt
  cannot hold a request for longer than the pace cap.

And the root's own bounds, reusing the per-flow derivation: `settle_ge_floor` (every
charge keeps the root above the floor), `settle_deficit_le_cap` (a floored root
reports a capped deficit).

### Many processes: the static split

The root lives in one process. A provider whose traffic arrives from **many**
processes cannot share it, so `Cluster.split` gives each process a slice that is
safe without coordination:

```ts
// five regions, weighted by capacity
const slices = Cluster.split(60_000, [100, 100, 50, 50, 12])
// -> shares that sum to at most 60 000, always
```

Proved by `split_sum_le_global`: when the weights sum to the total, the slices sum
to at most the ceiling. N processes do not buy N times the budget.

The tradeoff is honest and stated: a static split **cannot reallocate** to a region
that suddenly has spare capacity. That is the price of coordination-free safety. A
coordinated cross-process budget needs a shared clock and a state channel; it is
deliberately not attempted here, because a split that is correct when the network
partitions beats a shared budget that is wrong when it does.

### Reading the ceiling

```ts
const state = cluster.state()
// { tokens, burst, ratePerMin, scopes }
```

Operators can see the root's balance and which scopes have been seen, without
reading logs. `tokens` going negative is normal — that balance *is* the
backpressure — and it is floored at what the pace cap can repay.

## Enforcement: why the delay is a reservation, not a suggestion

This is the section to read if you are evaluating this against a plain SDK.

The governor computes a delay per request. That is a **policy**. Whether the
delay becomes actual spacing between sends is an **enforcement** question, and no
theorem about the governor answers it — it depends on how the adapter schedules.

The naive implementation, which most pacing code uses, does this per request:

```ts
const pace = await caliber.paceDelayMs(scope, tin, cost, flow)
if (pace > 0) await sleep(pace)
await fetch(url)
```

Under concurrency that is **advice, not control**. Every caller reads the same
bucket state at nearly the same instant, gets the same delay, sleeps in parallel,
and they all wake together. Measured on eight concurrent sends:

```
no queue  : 8 sends, distinct instants=1, span=0ms
with queue: 8 sends, distinct instants=8, span=70001ms
```

Eight requests, one departure instant. The delay was computed eight times and
enforced zero times. Concurrency divided the elapsed time by eight, which is to
say it **multiplied the rate by eight** — the exact opposite of the intent.

The adapter therefore keeps a `FlowQueue`. A caller **claims a departure slot
before it sleeps**, so the next caller's slot starts after it:

```ts
const at = Math.max(now(), next.get(key) ?? 0) + delay
next.set(key, at)          // the claim happens BEFORE the wait
await sleep(at - now())
await send()
```

Two theorems in `proofs/CaliberAdapter.lean` state what that buys:

- **`queued_vs_concurrent`** — for `k` requests of delay `d`, the queue spends
  `k · d` while the concurrent scheduler spends `d`. The ratio is exactly `k`,
  which is the rate multiplier an unqueued client gets for free.
- **`queued_strict_mono`** — with a positive delay, every send departs strictly
  after the one before it. The delay *is* spacing.

And the guard rails:

- **`queued_single`** — one request has nothing to serialise, so the queue adds no
  cost. A single-turn client pays nothing for the machinery.
- **`queued_zero_delay_no_spacing`** — a zero delay cannot space anything. This is
  why the governor's rate floor matters to enforcement and not only to the deficit
  rule: a zero rate would turn the queue into a no-op.
- **`queued_exact`** — the queue never invents waiting beyond the delays it was
  given.

Flows are independent. Two tenants do not serialise against each other, only
against themselves — the same unit the fair share splits on. That is what keeps
the queue from becoming a global bottleneck.

```ts
// the queue is per-adapter by default; share one across providers if you want
// their traffic serialised together
const queue = new FlowQueue()
const a = caliberFetch(fetch, caliber, queue)
const b = caliberFetch(fetch, caliber, queue)
```

## What the proofs found

Three defects, all silent, all fixed with a failing test first:

1. **A share that floors to zero tokens per minute ran unlimited.** The bucket
   could never refill, so the deficit rule reported nothing and the flow sent
   with no delay at all. Fixed by flooring the rate at one token per minute.
2. **Congestion was free below window 8.** The precautionary shed was
   `cwnd >> 3`, which is zero for every window in 1..7: the branch incremented
   the congestion counter and removed nothing. Fixed by flooring the shed at one
   unit.
3. **The fix for (1) was itself a defect.** Flooring the rate turned an unlimited
   flow into a permanently throttled one, because the debt was unbounded. A probe
   simulating 1000 minutes showed no recovery. Fixed by flooring the debt at what
   the cap can repay.

The third is the one worth reading `proofs/METHOD.md` for.

---

## Head-to-head: what "better" is measured against

The claim this package makes is not "it works" but "it is better than the SDK it
adapts". That claim needs an instrument, so there is one:
`demo/bench-head-to-head.mjs` runs the **same traffic** through an ungoverned
client and a governed one, against one simulated provider that behaves the way a
real one does — latency rises with sustained rate, and past a threshold it returns
429.

Measured (400 requests of 1 200 tokens, provider sustainable at 60 000 tokens/min,
overload at 90 000):

```
client      losses  loss%   elapsed_ms
ungoverned     399   99.8         8000
caliber         15    3.8      3836399
```

**What this says, stated plainly.** The governed client loses 96% fewer requests.
That is the property that matters: a 429 is a failed user turn, a retry, and a
worse experience. The ungoverned client, firing as fast as it can, is refused
almost every time — which is exactly what happens when an application ignores the
rate its provider will actually take.

**What it costs, also stated plainly.** The governed run takes 3.8 million
virtual milliseconds — 9.6 seconds per request on average, at the pace cap. The
window starts at 1 and this benchmark's provider returns instantly, so the law
never receives the latency signal that would let it grow. That is the honest
reading: at a closed window, pacing is maximally conservative, and a client that
values throughput over zero-loss should raise the sustainable rate rather than
expect the governor to guess.

**What this is not.** It is not a comparison against the real `@ai-sdk/openai`
or `@ai-sdk/openai-compatible` packages over a real network — that requires a
provider account and a load harness, and would be dishonest to fake here. It
compares *governed versus ungoverned transport* against a provider model with the
failure mode in question. The raw SDKs are ungoverned transport, so the
"ungoverned" row is what they do.

Run it yourself:

```bash
bun demo/bench-head-to-head.mjs
```

## Observability: one view, and a scrape

Two layers of the same answer. `snapshot()` is the object; `renderPrometheus()`
is the text a scraper reads.

```ts
import { snapshot, renderPrometheus } from "caliber-provider-sdk"

const report = await snapshot({ cluster, pool, service: () => caliber })
// { root: { tokens, burst, ratePerMin }, endpoints: [{ scope, window, mode, lastRttMs, paced, losses, healthy, failures }] }

// and for Prometheus:
app.get("/metrics", async (_req, res) => res.type("text/plain").send(renderPrometheus(report)))
```

The rule that shapes both: **an absent measurement is omitted, never rendered as
a zero.** A `caliber_root_tokens 0` line tells an operator the fleet is empty; a
missing line tells them nothing measured it. The report types every such field
`number | null` and the renderer emits no line for `null`. Proved in
`proofs/CaliberReport.lean` (`absent_is_not_zero`), and it is the reason a scrape
from this can be trusted.

Metric families:

| name | type | meaning |
|---|---|---|
| `caliber_root_tokens` | gauge | fleet bucket balance; negative is backpressure |
| `caliber_root_burst` | gauge | fleet burst allowance |
| `caliber_root_rate_per_min` | gauge | fleet sustainable rate |
| `caliber_endpoint_window` | gauge | congestion window, 1..16 |
| `caliber_endpoint_rtt_ms` | gauge | last measured round-trip |
| `caliber_endpoint_paced` | counter | sends delayed since process start |
| `caliber_endpoint_losses` | counter | loss signals since process start |
| `caliber_endpoint_healthy` | gauge | 1 routing, 0 demoted |
| `caliber_endpoint_failures` | gauge | consecutive failures |

**Caveat stated, not hidden:** the two counters reset when the process restarts.
Prometheus will see a counter reset, which it handles, but the totals are
per-process and not aggregated across a fleet. Aggregating them needs a shared
store this package does not ship.

## Building it

The package ships compiled output as well as sources:

```bash
bun install
bun run build     # tsgo -p tsconfig.build.json  -> dist/
```

`dist/` carries `.js`, `.d.ts` and source maps. The `exports` map points at the
compiled files with `types` alongside, so a consumer resolves

```ts
import { Cluster, EndpointPool, snapshot, renderPrometheus } from "caliber-provider-sdk"
import { caliberFetch, FlowQueue } from "caliber-provider-sdk/adapter"
```

by package name, with types. Verified by a probe that imports only through the
exports map and prints `EXPORTS-OK` — not by reading the map and assuming:

```bash
bun demo/caliber-exports-probe.mjs
```

**And verified from outside**, which is the stronger claim: a probe that
installs the package into a clean consumer and imports every entry by
**package name**, so the package's own `exports` field decides what resolves:

```bash
bun demo/outside-probe.mjs .
# OUTSIDE-PROBE-OK
```

A package whose files all load can still be unimportable, because the map is
what a consumer's resolver reads. That probe reads the map the way a consumer
does — by name — so it proves the map, not the files.

**One dependency, and it is a beta.** The engine is built on Effect 4, and the
package pins `effect@4.0.0-beta.83` — the same build the opencode tree runs, so
both ends of the pipe share one Effect. Effect 3 cannot run this engine: it has
no `Context.Service`, which is what the service tag is built from, and every
entry point throws on load under it. If you vendor this into a stack that must
stay on Effect 3, the service layer is the part that has to move.

The axis between the two drivers — what this one decides, what the user's
decides, and the nesting rule that joins them — is stated once, in
[`docs/the-two-drivers.md`](../docs/the-two-drivers.md).

## Measured caveats

Stated plainly, because a governor you cannot reason about is worse than none.

- **At the model level the tin is not visible.** `governedModel` wraps a model
  whose SDK replaced its own fetch; request headers are gone by then, so calls
  pace as whatever the binding passed. Use the fetch seam when you can.
- **`stats()` reports the endpoint rate, not a flow's share.** It has no flow
  argument. Per-flow accounting is available from the governor internally but is
  not exposed.
- **The window's upper bound is a constant.** `MAX_WINDOW = 16` is a flow
  multiplier, not a measurement of what your provider can take. Raising it is a
  code change, not configuration.
- **Loss detection is status-based.** 429 is a rate limit; 503/504/529 are
  overload. A provider that signals overload with a different status, or in the
  body of a 200, will not be seen as a loss. `extraLossStatus` exists on the
  compatible binding for the first case.
- **The proofs cover the model, not the runtime.** They guarantee the arithmetic
  of the transitions and the invariants of the state machine. They say nothing
  about `setTimeout` accuracy, event-loop starvation, or what your provider does
  with the connection. Those remain ordinary tests and measurement.
- **One process, one cluster.** State is in memory. `Cluster` gives one process a
  ceiling over many endpoints; across processes use `Cluster.split`, which is safe
  without coordination but cannot reallocate to a region with spare capacity. A
  coordinated cross-process budget is deliberately not attempted — see the
  multi-server section.

---

## File map

```
src/caliber/
  types.ts       constants, config, tin weights — the whole tuning surface
  yeah.ts        the congestion window law (faithful YeAH port)
  codel.ts       the early-warning delay signal
  cake.ts        tin-weighted fair share and the stride scheduler
  governor.ts    the composition: per-scope law + per-flow buckets
  cluster.ts     one ceiling over many endpoints (root bucket + static split)
  pool.ts        failover routing, and the guard that keeps the last endpoint
  report.ts      the aggregate view
  metrics.ts     the scrape
  service.ts     Effect service, env config, the enable switch
  index.ts       public surface

adapter/
  caliber-adapter.ts             provider-agnostic seam, zero AI SDK imports
  openai.ts                      drop-in binding for the [OI] provider
  openai-compatible.ts           drop-in binding for compatible gateways
  provider.ts                    the factory seam and the service handles
  provider-openai.ts             drop-in binding, [OI] factory
  provider-openai-compatible.ts  drop-in binding, compatible factory

test/
  caliber.test.ts           the law, the bucket, the flows, the partition
  adapter.test.ts           the seam: headers stripped, losses reported, fetch composed
  enforcement.test.ts       the queue: concurrent sends are serialised, not advised
  cluster.test.ts           the root: two endpoints cannot each spend the full budget
  pool.test.ts              failover, and the guard that keeps the last endpoint
  provider.test.ts          the factory seam
  report.test.ts            the aggregate view; null never renders as zero
  metrics.test.ts           the scrape: HELP/TYPE, labels, EOF, no fake zeros
  caliber-billing.test.ts   a governed turn is charged what the provider billed
  caliber-switch.test.ts    the switch: the entry is the switch, and it stays that way
  caliber-wire.test.ts      the compatible binding over a real HTTP server

demo/
  bench-head-to-head.mjs    ungoverned vs governed, same traffic, loss and time
  dummy-caliber.mjs         a simulated provider that degrades with load; runs
                             a naive client and a governed one side by side
  caliber-exports-probe.mjs imports only through the exports map; prints EXPORTS-OK

proofs/
  Caliber.lean              window bounds, CoDel rule (real-valued)
  CaliberActuator.lean      the integer truth: rateFor, shed, fair share, deficit
  CaliberGovernor.lean      the composition: bucket recurrence, partition, delay
  CaliberCluster.lean       the fleet ceiling: root verdict enforced, slices never sum past
  CaliberPool.lean          failover: the last healthy endpoint never leaves
  CaliberAdapter.lean       the queue: pacing becomes spacing (k·d vs d)
  CaliberProvider.lean      the factory seam: which factory wins
  CaliberFlow.lean          spacing needs both a pace and a reservation
  CaliberReport.lean        the view: never invents a scope, absence is not zero
  AxiomAudit.lean           the receipt: every theorem's axioms, printed
  METHOD.md                 how the proofs were obtained, and what they cost
  lakefile.toml             the build target (without it, nothing is checked)
  lean-toolchain            pinned Lean version
```

## Running it

```bash
bun install
bun test          # the suites
bun run build     # the compiled tree
bun run demo      # the simulated provider, naive vs governed
bun run bench     # ungoverned vs governed over 400 requests
```

## A note on what this is not

It is not a rate limiter. A rate limiter enforces a policy you already know. This
discovers the rate by watching latency, and holds a little below it. It is also
not a retry library: it makes the retry rarer, and reports the loss when it still
happens, but the retry is yours.

---

Private distribution. No licence attached; all rights reserved by the author.