# Caliber Provider SDK — the Provider driver

This is the driver a **provider** holds.

Collyrida is one SDK with two drivers over one engine. This one runs on the
provider's server and bounds what arrives through it. The other —
`../Caliber-User-SDK` — runs inside a user's own command line and paces what
they send. Both carry every algorithm, because both ends of a pipe have to be
able to move.

**What this driver decides: the window.** Its six values are the window's edges,
and they are yours to set.

**What it does not decide: where inside the window anyone moves.** Which traffic
class a flow runs at, which flow it belongs to, when its bytes leave — that is
the user's side, and the user's controller is the same instrument pointed at the
other end of the same pipe.

The one asymmetry is the nesting: your total bounds the sum, and the user's
distribution happens inside it. A user who sets a larger total than you allow
gains nothing. Inside your total, their freedom is complete.

---

## The window

Six values. Each is an edge, not a setting.

| value | the edge it sets | default |
|---|---|---|
| `sustainableTokensPerMin` | the rate a scope may spend | 60 000 |
| `burstAllowanceTokens` | how much may arrive at once | 20 000 |
| `targetLatencyMs` | the excess over the measured floor that counts as queueing | 2 000 |
| `codelIntervalSamples` | how many readings the floor and the spread are measured over | 32 |
| `toolSizing` | whether tool results are sized | false |
| `interactiveNeverPaced` | the human-turn exemption | true |

**`targetLatencyMs` is the one value still typed by hand.** A noisy link and a
clean one do not deserve the same target, and deriving it from the measured
spread is a named lane, not a finished feature. See
`../ROADMAP.md`, Lane 5.

**`interactiveNeverPaced: true` is the default, and it means what it says:** an
`interactive` flow is charged and never delayed. A provider who wants to shape
human turns must set it false. That is a deliberate default, not an oversight.

---

## What the window is for

Your clients will rate-limit each other. A thousand of them, each believing it
may spend the full rate, is the `N × budget` error one level up from the flow
queue — and when the queue does form, the refusal that comes back is a failed
turn, a retry, and a whole context re-sent. The cost lands on whoever's context
was largest, which is the last thing a user should be punished for.

This reacts to delay, not to loss. It watches the round-trip time of every
request, keeps a floor under it, and shrinks the sending window when latency says
the link is congested — before the queue overflows, so the refusal arrives rarely
rather than routinely. Loss-driven control is always one failure behind.

---

## The engine underneath

Eleven modules, shared byte-for-byte with the user driver. Measured
2026-11-29: the same sha256 for the same file, eleven of eleven, none differing.

| module | what it carries |
|---|---|
| `yeah.ts` | the congestion law: slow start, YeAH, competing, recovery; Reno and Vegas inside it |
| `cake.ts` | class-weighted fair share 100 / 50 / 12, and the SFQ stride scheduler |
| `codel.ts` | minimum-sojourn pacing with the ingest guard |
| `governor.ts` | one window law, one CoDel tracker and one token bucket per scope, and the settlement |
| `cluster.ts` | the root bucket over many endpoints, and the static split across processes |
| `pool.ts` | failover routing with the demote guard |
| `report.ts`, `metrics.ts` | the view and the Prometheus text |
| `service.ts` | the Effect service that wraps the engine |
| `types.ts` | the class weights, the depths, and the six window values |
| `adapter/` | six bindings, so a provider can also offer a drop-in client |

The engine settles each turn against the provider's own count: the request
estimate goes in before the send, the bill comes back after the response, and
only the difference is charged. A settled turn ends charged exactly what it was
billed. Proved in `lean-cover/CaliberGovernor.lean` as `turn_charge_is_billed`.

---

## What a provider calls

| export | what it is |
|---|---|
| `Cluster` | one ceiling over many endpoints, and a coordination-free split across processes |
| `Governor` | the per-scope engine: window law, pacing signal, token bucket, settlement |
| `EndpointPool` | failover routing with the demote guard — the last healthy endpoint never leaves service |
| `snapshot` | the fleet's state as data |
| `renderPrometheus` | the same state as metric text |

The package name is `caliber-provider-sdk` and its exports map carries seven
entry points: the engine root, the adapter root, and five bindings.

---

## What is measured

Measured 2026-11-29 in this tree:

- **98 tests passing, 0 failing, across 11 files**, 365 assertions.
- **Build exits clean**, no diagnostics.
- **`EXPORTS-OK`** — all seven entry points load through the exports map, and
  all fourteen export targets resolve to a file that exists.
- The engine modules are byte-identical to the user driver's.

**Not measured at all: the provider's own evaluation.** This tree has no `eval/`
directory. Nothing here says what the window costs a fleet over a long run, what
`Cluster.split` does across many processes, or what the demote guard does at its
threshold in a live run. Those are named in `../ROADMAP.md`, Lane 7, as work that
does not exist yet.

---

## What this is NOT verified to do

- **No fleet figure exists.** Every provider-side measurement is missing. The
  tests prove behaviour on a modelled fleet, not a real one.
- **`Cluster.split` cannot reallocate.** The split is coordination-free, which
  buys safety without a coordinator and gives up the ability to move budget
  between processes after the fact. That is the trade, stated rather than hidden.
- **The demote guard is proved for the model, not for the wire.** The theorem
  holds over the Lean model; the suites carry it to the code.
- **`targetLatencyMs` is typed, not derived.** Every provider is given 2 000 ms.
- **The guarantees cover the model.** `lake build` and the axiom receipt cover
  the Lean model of the engine; the port-back and the suites carry them to the
  TypeScript.

---

## Licence

The shared engine is dual-licensed **AGPL-3.0-or-later OR EUPL-1.2**. This
artifact's default is **EUPL-1.2**, the EU-compatible copyleft a provider can
adopt without a procurement fight. See `../LICENSING.md` for the single
statement of the grant.
