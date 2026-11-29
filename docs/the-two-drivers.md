# The two drivers

Collyrida is **one SDK with two drivers**. Same engine, same numbers, same
proofs. What differs is who holds the wheel.

- The **user driver** (`Caliber-User-SDK/`) is what a user holds, from inside
  their CLI. It decides where inside the window to move.
- The **provider driver** (`Caliber-Provider-SDK/`) is the same SDK, driven from
  the provider's end. It sets the window the user steers inside: the bounds, the
  maximum, the minimum.

**This page states the axis once.** Every other document points here rather
than restating it, so no two documents can disagree about it.

## One engine, and both sides carry all of it

The engine is eleven modules. **Both SDKs contain every one of them**, and
every algorithm — the congestion law, the fair share, the CoDel signal, the
fleet ceiling, the failover routing, the report and the scrape.

There is no "congestion side" and no "shaping side". A user's adapter runs
YeAH *and* CAKE *and* CoDel. A provider's SDK runs the same YeAH, the same
CAKE, the same CoDel. `Governor` is a class inside the shared engine — the
composition of the window law, the pacing signal and the per-flow bucket — and
both SDKs use it. Calling either side "the governor" re-imports the old
mechanism axis, and that confusion is what this page exists to prevent.

## The seam, and the knobs

| | the user driver | the provider driver |
|---|---|---|
| where it runs | the user's process, inside their CLI | the provider's process, on their server |
| what it attaches to | an AI SDK provider factory, through `adapter/` — `caliberFetch`, `withCaliber`, `governedModel` | the provider's own request path, through `Governor` and `Cluster` called directly |
| its entry points | `createCaliberProvider`, `createCaliberCompatibleProvider` — the loader finds an export starting with `create` and calls it synchronously | `Cluster`, `Governor`, `EndpointPool`, `snapshot`, `renderPrometheus` |
| its knobs | `tin` (traffic class: interactive / bulk / probe) and `flow` (identity) | the six config values: `sustainableTokensPerMin`, `burstAllowanceTokens`, `targetLatencyMs`, `codelIntervalSamples`, `toolSizing`, `interactiveNeverPaced` |
| what it decides | where inside the window to move | where the window's edges are |
| what it ships | the engine plus the adapter seam | the engine as the product, with the adapter bindings included so a provider can also offer a drop-in client |

**In one line:** the user driver is a *client* library that paces the user's
own outgoing requests. The provider driver is a *server* library that bounds
everything arriving through the provider.

## The nesting rule — the only asymmetry

The provider's total bounds the sum. The user's distribution happens **inside**
it.

A user who sets a larger total than the provider allows gains nothing.
Inside the total, the user's freedom is complete — a distribution, not a
tightened copy.

That is what "both tables hold the keys" means concretely: the same operations,
on both sides, over the same tokens, from opposite ends.

## The six operations, and who holds them

The provider controls a **distribution**: how the budget splits across traffic
classes (`cake.ts:19-31`, weights 100/50/12), across endpoints (`pool.ts`),
across regions and processes (`cluster.ts`), plus the envelope itself
(`types.ts:54-61`) and the per-scope law.

The user controls the same tokens from the other end of the same pipe, and gets
the same classes of operation over departures.

| the operation | the provider's side | the user's side |
|---|---|---|
| **weight** | class weights 100/50/12 | weight its own flows: the live session, compaction, titles, embeddings |
| **route** | `EndpointPool` across its servers | choose endpoint or provider per flow |
| **split** | `Cluster.split` across regions | split its own budget across its own tasks |
| **envelope** | the six config values | its own budget, burst and patience |
| **defer** | pace arrivals at the server | pace departures from the client, and defer a send outright |
| **law** | the per-scope window law | its own window behaviour per flow |

**Five of the six already act for the user, unprompted.** `tin` declares a
class and `fairShare` applies 100/50/12 to it; `EndpointPool` demotes a failing
endpoint and re-routes without being asked; the fair share divides the budget
across the user's active flows; the bucket deficit paces and `FlowQueue` claims
the departure slot before sleeping; and the per-scope window opens, sheds, halves
and recovers, per flow and per scope. One two-word declaration cascades the
whole chain: weight, share, rate, bucket drain, deficit, pace, queue slot.

What is partial is the **voice** — the ability to *declare* what those five
should do rather than accept the default. See `docs/the-wheel.md`.

## Why both sides exist

A user with no controller is at the mercy of the provider's queue. A provider
with no window is at the mercy of a user who can reshape the model. Each half
exists because the other is strong.

Neutrality is not a moral position, it is the revenue model: take a side and
half the market has no reason to buy. So we never decide how fast is right — we
hand both sides the same instrument and let them settle it.

**The money is not in the tokens that work, it is in the tokens that fail.** A
paced request never builds the provider's queue, so it is never refused, so
there is nothing to retry. A retry re-sends the whole context, the largest
single cost in a long session. A steady stream keeps the prompt cache warm, so
the re-sent prefix bills at the cached rate.

## The frame: the Midas Bank

The easter egg is the argument, not decoration on top of it.

*「C」 — The Money of Soul and Possibility Control* (2011, eleven episodes, Kenji
Nakamura, Tatsunoko). Kimimaro Yoga is drawn into the **Financial District**,
where the currency is **Midas Money**, issued by the **Midas Bank**. Every
entrant has an **Asset** that embodies their future. Deals are fought for money,
but the real stake is the future: lose enough and a person becomes hollow —
alive, with nothing ahead.

**The currency is collateralised by the future of people who never signed.** A
country's possibility is spent, and the spending appears on no ledger its
citizens can read. The name is exact: **Midas** — everything turns to gold and
the gold is worthless because nothing else is left. The Bank is named for the
curse, not the gift.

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
ledger pays with something they cannot see.**

Neutrality survives the frame intact, and that is why it is the right frame.
**The Midas Bank is not a villain. It is a bank.** It issues the currency and is
entitled to its window. Mikuni is not a hero either — he wants to control the
District, not free anyone from it. The show's position is that the system is
the system, and the only real question is whether you hold a controller inside
it. That is our position exactly, and it is why we ship both halves.

## Where the proofs are

One set of proofs, for one engine, at `D:\OPENCODE-SRC\lean-cover` — mirrored,
hash-verified, in `Caliber-Provider-SDK/proofs/`. The mirror is never a build
site.

Every theorem's axiom base is `propext`, `Classical.choice`, `Quot.sound` or
empty. No `sorry`, no custom axioms. The receipt is `AxiomAudit.lean`.

The proofs cover the engine, not the runtime. They say nothing about timer
accuracy, event-loop starvation, or what a provider does with the connection.
