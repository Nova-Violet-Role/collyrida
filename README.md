# Caliber — two deliverables, one engine

This archive carries **two separate things**. They share the same engine and the
same proofs, but they are not the same artifact and must not be confused.

```
caliber-governor/     PROVIDER CALIBER — the standalone SDK
caliber-fork/         FORK CALIBER     — the opencode-src integration
```

## Provider Caliber — `caliber-governor/`

The product a provider ships. A self-contained package: congestion control and
traffic shaping for LLM token flow, with a faithful YeAH + CAKE + CoDel port, a
fleet ceiling, failover routing, a scrapeable report, compiled output with
types, and nine Lean proof files.

It knows nothing about opencode. It can be consumed by any TypeScript project.

- **Use it** when you are the provider, or you are building an SDK on top.
- **Entry point:** `caliber-governor/README.md`
- **Proofs:** `caliber-governor/proofs/` (nine files, `METHOD.md` explains how)
- **Build:** `caliber-governor/dist/` is already built; sources are beside it.

## Fork Caliber — `caliber-fork/`

The integration that makes **opencode-src** use the engine as the adapter for the
SDKs it already hosts: the seam, the factory, two bindings, one tsconfig, the
compiled output the provider loader imports, the `opencode.jsonc` entry that
replaces `@ai-sdk/openai` and `@ai-sdk/openai-compatible` — and the evaluation
that says what it delivers.

It exists because the fork's loader has a specific contract — a `create*` export,
called with one object, not awaited — and the fork's import paths differ from the
package's. Those two facts are the whole reason this is a separate tree.

- **Use it** when you are wiring Caliber into opencode-src.
- **Entry point:** `caliber-fork/README.md` (carries the jsonc snippet)
- **Evaluation:** `caliber-fork/eval/` (scripts, JSON, twelve figures)

## Why they are separated

The package's `adapter/*.ts` imports `../src/caliber/...`; the fork's copy lives
at `src/caliber/adapter/*.ts` and imports `../...`. Copying files between the two
without rewriting those paths is a real build failure, and it is why the fork
tree mirrors the live layout exactly.

Keeping them apart also means the package stays shippable on its own: nothing in
`caliber-governor/` depends on opencode, and nothing in `caliber-fork/` is
required to use it.

## What the evaluation established

Measured live against `muse-spark-1.3-contributor` at effort `max`, with
`@ai-sdk/openai` and `@ai-sdk/openai-compatible` as the baseline, six runs per
arm for integrity and three for timing.

| | `@ai-sdk/openai` | `@ai-sdk/openai-compatible` | Caliber |
|---|---|---|---|
| answer text identical to the wire | 6/6 | 6/6 | 6/6 |
| **thinking chain identical to the wire** | **0/6 — 146 chars lost** | 6/6 | 6/6 |
| **reasoning ahead of content** | **0/6** | 6/6 | 6/6 |
| SDK overhead, first delta to first part | 0 ms | 0 ms | 0 ms |
| cost per turn | $0.0001427 | $0.0001343 | $0.0001148–$0.0001364 |
| inter-chunk gap, every arm | 44 ms | 44 ms | 39–44 ms |

Three findings, and only three:

1. **The answer text arrives intact everywhere.** 36 of 36 runs, six arms.
2. **The thinking chain does not survive the `openai` path.** 96–192 characters
   were carried on the wire and none reached the application, in every run, and
   reasoning never preceded content. The compatible path — which Caliber is built
   on — carries the chain whole, in order, every time.
3. **Shaping costs no tokens and no SDK time.** It delays the request and never
   the bytes: inter-chunk gaps stayed flat while time-to-first-byte moved from
   3 042 ms to 7 114 ms as the configured rate was set lower.

Full detail and all twelve figures: `caliber-fork/eval/README.md`.

## What is proved

Nine Lean files, every theorem's axiom base `propext` / `Classical.choice` /
`Quot.sound` or empty — no `sorry`, no custom axioms.

| file | what it covers |
|---|---|
| `Caliber.lean` | window bounds on six transitions, the CoDel pace rule |
| `CaliberActuator.lean` | `rateFor`, the shed, fair share, the deficit rule |
| `CaliberGovernor.lean` | the bucket recurrence, the partition law, the composed delay |
| `CaliberAdapter.lean` | the queue: pacing becomes spacing (`k·d` vs `d`) |
| `CaliberCluster.lean` | the fleet ceiling: root verdict enforced, slices never sum past |
| `CaliberPool.lean` | failover: never invents an endpoint, never demotes the last healthy |
| `CaliberReport.lean` | the view: never invents a scope, absence is not zero |
| `CaliberProvider.lean` | the loader contract: `create*` prefix, order decides, explicit wins |
| `AxiomAudit.lean` | the receipt — prints the axiom base per theorem |

Build with `LAKE_JOBS=1` on Windows: parallel Lean fails here as a read error
naming a different `.olean.private` on each run.

## What each side does NOT claim

**Provider Caliber** does not claim to be tested against a real provider over a
real network under load. The head-to-head compares governed versus ungoverned
transport against a simulated provider with a realistic failure mode; both raw
SDKs are ungoverned transport, so the comparison is fair, but it is not a load
test.

**Fork Caliber** claims what the evaluation measured: the text arrives intact on
every arm, the thinking chain arrives whole on the compatible path and is lost on
the `openai` path, the SDK overhead is nil, and the shaping cost lands on the
request rather than on the bytes. It does not claim a load test, it does not
claim behaviour on another provider, and it names one measured cost it has not
fixed: an aborted request keeps the pacing slot it claimed, so the next
concurrent request waits one pace deeper than it needed to.
