# Collyrida — the user driver

The client half of one SDK. Collyrida ships two drivers over one engine: this
one paces what **you** send, and the other bounds what arrives through a
provider. Both halves carry every algorithm — the congestion law, the fair
share, the CoDel signal — because both ends of a pipe have to be able to move.

**What this driver decides: where inside the window you move.** Your traffic
class (`tin`), your flow identity (`flow`), which endpoint carries a request,
how much of your budget is spent now rather than later, and whether a send
happens at all. The provider sets the window's edges; you decide how to move
inside it. The one asymmetry is the nesting: the provider's total bounds the
sum, and your distribution happens inside it. A larger total than the provider
allows buys you nothing — inside the total, the distribution is yours.

**What it does not decide: the window's edges.** Those are the provider's, and
this driver does not touch them.

Most clients respond to a provider's limits the same way: retry, back off on
failure, and hope. That is loss-driven control, and it is always one failure
behind. This is delay-driven: it watches the round-trip time of every request,
paces *before* the provider's queue overflows, and shrinks its own sending
window when latency says the link is congested — so the 429 arrives rarely
rather than routinely.

The money is not in the tokens that work, it is in the tokens that fail. A
paced request never builds the provider's queue, so it is never refused, so
there is nothing to retry. A retry re-sends the whole context, and that is the
largest single cost in a long session. A steady stream keeps the prompt cache
warm, so the re-sent prefix bills at the cached rate. A controlled flow keeps
the model's reasoning chain shorter, and reasoning is most of a reasoning
model's output.

**You can decide to be slower on purpose** and end a long session paying a
fraction of what an unpaced one would have cost — because you shepherd
latency, token flow and consistency, and the bill follows the shepherding.
Slow is one axis. The others are flow, class, endpoint, burst and deferral,
and they are the rest of the surface.

This directory is the **integration** side, kept separate from the standalone
package beside it (`../Caliber-Provider-SDK`). That package is the SDK a
provider ships; this is what makes **opencode-src** use it as the adapter for
the SDKs it already hosts.

Underneath: the seam, the factory, two bindings, one tsconfig, the compiled
output the provider loader imports — and the evaluation that says what it
delivers.

The axis between the two drivers — what this one decides, what the provider's
decides, and the nesting rule that joins them — is stated once, in
[`docs/the-two-drivers.md`](../docs/the-two-drivers.md).

## The loader contract

`packages/opencode/src/provider/provider.ts` does exactly this:

```js
const mod = await import(importSpec)          // importSpec from api.npm
const fn = mod[Object.keys(mod).find((key) => key.startsWith("create"))!]
const loaded = fn({ name: model.providerID, ...options })
```

Four consequences, each of which shaped these files:

1. **The export name must start with `create`.** `createCaliberProvider` and
   `createCaliberCompatibleProvider` qualify.
2. **Exactly ONE such export per module.** The lookup takes the first match, so a
   second `create*` would be shadowed silently — proved in
   `proofs/CaliberProvider.lean` (`head_wins`, `no_prefix_no_factory`).
3. **The call is not awaited.** `fn(...)` is called synchronously, so the upstream
   SDK must be imported **statically**. That is why there is one file per
   upstream rather than one file taking a package name.
4. **`api.npm` may be a `file://` URL.** No npm publish is needed.

The loader also installs its own `fetch` before it calls a provider factory —
that is where the chunk, header and SSE timeouts live. The adapter therefore
**composes under** that fetch rather than replacing it, and a test pins it
(`test/caliber-provider-compose.test.ts`). A governor built on `globalThis.fetch`
would silently remove every timeout the loader applied.

## The files

| file | role |
|---|---|
| `src/caliber/adapter/caliber-adapter.ts` | the seam: `caliberFetch`, `FlowQueue`, `governedModel`, `governedModelFor`, `withCaliber`, and the stream tap |
| `src/caliber/adapter/provider.ts` | `createCaliber(options)` — the factory, provider-agnostic — and `caliberService()` |
| `src/caliber/adapter/provider-openai.ts` | imports `@ai-sdk/openai` statically, exports `createCaliberProvider` |
| `src/caliber/adapter/provider-openai-compatible.ts` | imports `@ai-sdk/openai-compatible` statically, exports `createCaliberCompatibleProvider` |
| `src/caliber/*.ts` | the governor itself, unchanged from the package |
| `tsconfig.caliber.json` | builds `src/caliber` → `dist-caliber/` |
| `eval/` | the measurement: scripts, the JSON they produced, twelve figures |

## Wiring it into `opencode.jsonc`

The provider entry names the **compiled** module:

```jsonc
{
  "provider": {
    "refuseless": {
      "npm": "file:///D:/OPENCODE-SRC/opencode-dev/packages/llm/dist-caliber/adapter/provider-openai-compatible.js",
      "name": "Refuseless",
      "options": {
        "baseURL": "https://api.refuseless.com/v1",
        "tin": "interactive"
      },
      "models": { "deepseek-v4.1-flash-fast": {} }
    }
  }
}
```

**The switch is presence.** There is no environment variable to set, and none
that can turn it off: a provider entry either names Caliber or it does not. The
only other way off is a `Layer` override, which exists for tests.

### Choosing `tin`

`interactive` is a human waiting and is never delayed; `bulk` is background work
and absorbs the waiting. Measured on this machine, one-word turn through
`api.refuseless.com`:

| entry tin | elapsed |
|---|---|
| `bulk` (default knobs: 60 000 tokens/min, 20 000 burst) | 38 038 ms |
| `bulk` with the rate raised to 6 000 000 tokens/min | 8 010 ms |
| `interactive` | 7 802 ms |

A human-facing entry is `interactive`; shaping is switched on by adding a
second entry on the same endpoint with `tin: "bulk"`.

### The stream tap

`observeStream` is part of the adapter, not a test helper: it is the only place
on the byte path where token-level timing can be measured. It is opt-in, it does
not change a byte, and it can keep what it saw so that what the provider sent
can be compared against what the application received.

```ts
const provider = createCaliberCompatibleProvider({
  name, baseURL, apiKey, tin: "bulk",
  onStream: (sample) => { /* ttfb, ttft, thinking gap, inter-chunk gaps */ },
  collect: true,          // also keep the text, the reasoning and their order
})
```

## What the evaluation found

Full detail and all twelve figures in `eval/README.md`. The headline, measured
live against `muse-spark-1.3-contributor` at effort `max`, with
`@ai-sdk/openai` and `@ai-sdk/openai-compatible` as the baseline:

| | `@ai-sdk/openai` | `@ai-sdk/openai-compatible` | Caliber |
|---|---|---|---|
| answer text identical to the wire | 6/6 | 6/6 | 6/6 |
| **thinking chain identical to the wire** | **0/6 — 146 chars lost** | 6/6 | 6/6 |
| **reasoning ahead of content** | **0/6** | 6/6 | 6/6 |
| SDK overhead, first delta to first part | 0 ms | 0 ms | 0 ms |
| time to first part the app can show | 4 367 ms | 2 712 ms | 2 647–5 025 ms |
| cost per turn | $0.0001427 | $0.0001343 | $0.0001148–$0.0001364 |

The answer text arrives intact on every arm. The **thinking chain does not** on
the `openai` path: 96–192 characters were carried on the wire and none reached
the application, in every run, and reasoning never preceded content. Caliber
carries the chain whole, in order, every time.

Shaping costs no tokens and no SDK time. The only thing it costs is the wait it
deliberately inserts — and that wait lands on the **request**, never on the
bytes: inter-chunk gaps stayed at 39–44 ms on every arm while time-to-first-byte
moved from 3 042 ms to 7 114 ms as the rate was set lower.

## Building it

```bash
cd packages/llm
node_modules/.bin/tsgo -p tsconfig.caliber.json   # or: npx tsgo
# -> dist-caliber/
```

`packages/llm` needs `@ai-sdk/*` resolvable to typecheck the two binding files.
In this fork they live under `packages/opencode/node_modules/@ai-sdk`; a junction
was created at `packages/llm/node_modules/@ai-sdk` pointing there.

## What is verified

Measured 2026-11-28 on this machine, every exit code read directly.

- **A real `opencode` start loads the entry.** `OPENCODE_CONFIG` pointing at a
  probe config whose `npm` is the built `provider-openai-compatible.js`:
  `bun run ./src/index.ts models caliber-probe` printed
  `caliber-probe/deepseek-v4.1-flash-fast`, exit 0. The control — the same launch
  with the entry removed — printed `Provider not found: caliber-probe`, exit 1.
- **A governed request is answered by the real endpoint.** The live probe sends
  one completion through the raw SDK and one through the adapter, against
  `https://api.refuseless.com/v1`, and asks the governor what it saw.
- **The live config runs.** With both entries switched to the adapter, a real
  `opencode run --model refuseless/deepseek-v4.1-flash-fast` answered
  `INTERACTIVE-OK` in 7 802 ms, and `models` still lists 10 refuseless models and
  13 cpa-gui models — the same counts as before the edit.
- **There is one governor.** `packages/core`'s `caliber` node yields the
  adapter's singleton instead of building a second one
  (`test/provider/caliber-shared-service.test.ts` pins the identity).
- **The old path is gone.** `src/provider/caliber-fetch.ts` and its two suites are
  deleted; `provider.ts` no longer installs a fetch-level governor and no longer
  imports one. `test/provider/caliber-single-path.test.ts` walks the sources and
  fails if a second implementation appears.
- **The switch has one rule.** `test/caliber-switch.test.ts` asserts that a
  service built with no override is on, that a `Layer` override turns it off, and
  that no source file reads `OPENCODE_CALIBER`.
- **A refusal passes through intact** and is counted: a 429 through the
  governed fetch reaches the SDK with its status and message, and the governor
  records the loss.
- Suites: `packages/llm` 381 pass / 0 fail across 41 files; the caliber suites in
  `packages/opencode` 22 pass / 0 fail; `tsgo --noEmit` clean in `llm`, `core`
  and `opencode`.

## What is NOT verified

- **The loss probabilities are modelled**, not observed production loss. Every
  figure that draws the model says so in its own subtitle.
- **One model, one endpoint.** The findings are about this model through this
  endpoint.
- **Six and three repeats, not hundreds.** A property that appears once and not
  again is not a property, which is why the summaries report fractions.
- **An aborted request keeps the slot it claimed.** Measured: with one request
  aborted during its pace and a second issued at the same moment, the second
  departed at 2 563 ms where the same request alone departed at 963 ms. The
  rate is still respected — the pipe never over-sends — but the second request
  waited for a departure that was never going to happen. The cost is latency,
  not correctness, and it is one pace deep.
- **A governed stream is not a governed model call.** `doStream` is wrapped and
  typed and measured end to end; `doGenerate` is wrapped and typed.
