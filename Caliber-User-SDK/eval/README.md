<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber evaluation

Thirteen figures, eight measurement files, one rule: **every number drawn is a
number that came off a wire or out of the real modules.** Nothing is typed in by
hand, so a figure cannot drift from the run that produced it.

```
eval-integrity.json   does the adapter carry what the provider sent?   ← headline
eval-adapters.json    three adapters, one wire, one tap, streamed
eval-live.json        the four-turn continuity script
eval-model.json       the flow layer, driven through the real modules
eval-billing.json     one governed turn: the provider's bill vs the scope charges
eval-launcher.json    live-lane single turn plus a four-turn session, Dec 18
eval-ledgers.json     six turns: charged delta vs bill, plus the pre-fix turn
eval-session.json     five-turn billed sessions, raw vs governed, Dec 22
svg/                  thirteen figures, thirteen distinct visual grammars
png/                  twelve figures (figure 13 is SVG-only)
```

The model is `muse-spark-1.3-contributor` at effort `max`, against the same
endpoint, through the same tap. The two originals: `@ai-sdk/openai` and
`@ai-sdk/openai-compatible`. Are the baseline, because they are what
`opencode.jsonc` used before the switch.

---

# What the product delivers

## 1. It carries the thinking chain. The `openai` path does not.

Measured over 2 runs per arm (Dec 22), comparing the reasoning characters the
provider put on the wire against the reasoning characters the application
received.

| arm | text intact | reasoning intact | order intact | reasoning before content |
|---|---|---|---|---|
| `@ai-sdk/openai` | 2/2 | **0/2. 131 characters lost** | **0/2** | **0/2** |
| `@ai-sdk/openai-compatible` | 2/2 | 2/2 | 2/2 | 2/2 |
| Caliber @ 12 000 tpm | 2/2 | 2/2 | 2/2 | 2/2 |
| Caliber @ 60 000 tpm | 2/2 | 2/2 | 2/2 | 2/2 |
| Caliber @ 240 000 tpm | 2/2 | 2/2 | 2/2 | 2/2 |
| Caliber, unpaced | 2/2 | 2/2 | 2/2 | 2/2 |

The `@ai-sdk/openai` chat path carried 131 characters of reasoning on the wire
and delivered **none** of them to the application, in every run, and never put
reasoning ahead of content. The compatible path. Which Caliber is built on.
Carries the chain whole, in order, every time.

The answer text itself was byte-identical between wire and application in
**12 of 12 runs across all six arms**. Caliber degrades nothing.

> Figure 09 draws this: the bar is what was sent, the marker is what arrived.

## 2. The application sees the thinking immediately

Time from the request to the first part the application actually saw (Dec 22,
medians over 2 runs):

| arm | first part |
|---|---|
| `@ai-sdk/openai` | 4 869 ms |
| `@ai-sdk/openai-compatible` | 2 690 ms |
| Caliber @ 240 000 tpm | 4 481 ms |
| Caliber @ 60 000 tpm | 8 069 ms |
| Caliber @ 12 000 tpm | 9 325 ms |
| Caliber, unpaced | 2 528 ms |

The `openai` path is **2.2 s slower to first visible output**, because the
application has nothing to show until the answer starts. The reasoning it
received is not the reasoning it can see. The compatible path, and therefore
Caliber, hands the chain over as it arrives.

## 3. It adds no cost and no latency of its own

The SDK's own overhead. The time from the first delta on the wire to the first
part the application saw. Is **0 ms on every arm**, measured with absolute
timestamps so the two clocks cannot be mixed up.

Token cost, priced from the models.dev catalogue ($0.10/M input, $0.20/M
output), medians over 2 runs (Dec 22):

| arm | cost per turn | prompt tokens | output tokens |
|---|---|---|---|
| `@ai-sdk/openai` | $0.0001151 | 30 | 560.5 |
| `@ai-sdk/openai-compatible` | $0.0001425 | 30 | 697.5 |
| Caliber @ 12 000 tpm | $0.0001665 | 30 | 817.5 |
| Caliber @ 60 000 tpm | $0.0001552 | 30 | 761 |
| Caliber @ 240 000 tpm | $0.0001467 | 30 | 718.5 |
| Caliber, unpaced | $0.0001485 | 30 | 727.5 |

Every arm costs the same to within the model's own reasoning-length variance.
**Shaping costs no tokens.** The only thing it costs is the wait it deliberately
inserts. The whole session agrees: five growing turns bill $0.0005827 raw
against $0.0005919 governed (1.016x), with zero refusals and zero retries on
both arms. The pace costs 27.9 s of wall time, not tokens
(`eval-session.json`, Dec 22).

## 4. It delays the request, not the bytes

Three repeats per arm (Dec 22), every arm streamed through the same tap:

| arm | time to first byte | gap p50 | gap p95 |
|---|---|---|---|
| `@ai-sdk/openai` | 2 931 ms | 51.5 ms | 2 055 ms |
| `@ai-sdk/openai-compatible` | 3 091 ms | 49 ms | 2 251 ms |
| Caliber @ 240 000 tpm | 2 666 ms | 49 ms | 1 569 ms |
| Caliber @ 60 000 tpm | 2 863 ms | 49 ms | 2 165 ms |
| Caliber @ 12 000 tpm | 2 895 ms | 48 ms | 1 873 ms |

Time to first byte does not resolve the configured rate in this run. 2 666 to
3 091 ms across all five arms. At burst 0 the tightest rate paces a 30-token
prompt by about 150 ms, which sits below the model's own variance, so the
gradient the November run showed is not reproduced here. The inter-chunk gap is
steady as before: 48–51.5 ms on every arm. The stream is never slowed; its
**start** moves only by the pace, and the pace here is small.

> Figures 10 and 11 draw this.

## 5. Under concurrency it is control, not advice

Three governed streams at once, against the real endpoint:

```
first byte at  3 310 ms / 2 679 ms / 2 821 ms
3 distinct departures, spread 631 ms, all three streams complete
```

Without the queue they would have left together, and the pacing would have been
advice. With it they leave distinctly apart, 631 ms from first to third, and
every one of them still finishes.

> Figure 12 draws this.

## 6. A refusal reaches the application intact, and is counted

Against a local server so no real endpoint is made to fail: a `429` through the
governed fetch reaches the SDK with its status **429** and its message
`rate limit reached`, and the governor counts the loss (`lossCount: 1`).

## 7. An abandoned request keeps the slot it claimed

Measured (Dec 22, on the live engine): a request aborted during its pace, with
a second request issued at the same moment. The second departed at **242 ms**;
the same request alone on a fresh pipe departed at **82 ms**.

The rate is still respected, the pipe never over-sends, but the second request
waited for a departure that was never going to happen. The cost is latency, not
correctness, and it is one pace deep. This is the honest shape of the finding
and it is the one behaviour a reader should know before enabling the governor
against a provider with a slow queue.

---

# 8. The governor is charged what the provider bills

`eval-billing.json` is the answer to the question the whole shaping layer
stands on: is the meter the governor paces by the real one?

Measured against a local provider model that answers with a known usage block
(`prompt_tokens 28`, `completion_tokens 576`, `total_tokens 604`):

| scope | charged before | charged now |
|---|---|---|
| `caliber://model` (the model's own bill) | 21 | **604** |
| the endpoint scope (the bytes on the wire) | 24 | 0 |
| **total charged** | **45** | **604** |

Before, the turn was charged 45 tokens against a bill of 604. The governor
was pacing a pipe it believed was nearly empty, thirteen times under the
truth. The request estimate (the body length in characters, four to a token)
is a proxy for the PROMPT; the provider bills the completion too, and for a
reasoning model the completion is most of the turn.

Now the model scope is charged the provider's own count, exactly: the
settlement tops the estimate up to the bill, and a settlement that arrives
twice lands on the bill once. The endpoint scope keeps no charge of its own.
The prompt half it once held was the double count `[3.1]` removed. So the
total is the bill exactly: 604 against 604, re-measured Dec 22.

Reproduce:

```bash
cd packages/llm
bun eval/caliber-eval-billing.mjs     # -> the two scopes and their charges
bun eval/caliber-eval-stream-shape.mjs # -> where a streaming call reports its count
```

**The fallback, stated.** A provider that reports no count at all leaves the
request estimate standing, and the gap returns. The adapter asks for the
count (`includeUsage`, which the request body shows as
`stream_options.include_usage`), but a gateway that ignores the request
cannot be measured against. That is a provider-side fact, not a knob.

---

# The continuity script

Four turns, identical script, both paths:

| | raw | Caliber |
|---|---|---|
| turn 1 items | [1,2,3] | [1,2,3] |
| turn 2 ("continue") | [4,5,6] | [4,5,6] |
| turn 3 ("continue") | [7,8,9] | [7,8,9] |
| reasoning on continuation turns | yes, yes | yes, yes |
| multi-turn recall | "7" correct | "7" correct |

Two bare `continue` prompts took the list from three facts to nine on both arms,
with reasoning present on every continuation turn, and the planted number
recalled correctly at the end.

---

# The modelled figures, and why they are still here

Figures 02, 03, 04, 05, 06 and 07 are driven by the **real modules**
(`Governor`, `YeahLaw`, `CoDel`, `fairShare`, `FlowQueue`) against a provider
**model**: one that sustains a rate, whose latency rises with load, and which
returns 429 past a ceiling.

They are not a load test, and every figure that draws them says so in its own
subtitle. They are here because a probability of refusal under load is not
something a real endpoint should be asked for, and because they are what
attributes the behaviour to its parts:

| figure | claim |
|---|---|
| 02 | loss probability as demand rises. Ungoverned loses 70.7% at the top of the sweep, every paced policy loses none |
| 03 | the rooftop: how tight the provider can get before each policy first breaks |
| 04 | the two pace signals isolated. Bucket debt by request size, CoDel excess by round trip |
| 05 | one budget divided between traffic classes. Weights 100/50/12, shares never past the pool |
| 06 | the congestion window through a congestion episode. 1..16, never outside |
| 07 | Reno against Vegas. The rate Reno offers and loses, and Vegas never offers |

Figures 01 and 08 are the composed view: what a governed request passes
through, and the measured head-to-head.

---

# Reproducing

```bash
cd packages/llm

bun eval/caliber-eval-model.mjs                      # -> eval-model.json    (EVAL-MODEL-OK)
CALIBER_EVAL_KEY=... bun eval/caliber-eval-adapters.mjs   # -> eval-adapters.json (EVAL-ADAPTERS-OK)
CALIBER_EVAL_KEY=... bun eval/caliber-eval-integrity.mjs  # -> eval-integrity.json (EVAL-INTEGRITY-OK)
CALIBER_EVAL_KEY=... bun eval/caliber-eval-session.mjs    # -> eval-session.json   (EVAL-SESSION-OK)
bun eval/caliber-eval-ledgers.mjs                    # -> eval-ledgers.json   (EVAL-LEDGERS-OK)
bun eval/caliber-eval-render.mjs                     # -> svg/*.svg          (EVAL-SVG-OK)
bun eval/caliber-eval-verify.mjs                     # -> geometry, content, traceability, grammar (EVAL-SVG-VERIFY OK)
```

`caliber-eval-verify.mjs` is the instrument that replaces looking at the
figures: every coordinate against the canvas, no empty text, each figure
carrying the marks its grammar needs, **no two figures sharing a grammar**, and
every figure embedding a number traceable to the measurement JSON.

## What this does not claim

- **The loss figures are modelled**, not observed production loss.
- **One model, one endpoint.** The findings are about this model through this
  endpoint; another provider will have its own numbers.
- **The live runs are six and three repeats**, not hundreds. A property that
  appears once and not again is not a property, which is why the summaries
  report fractions rather than booleans.
- **An abort holding its slot is a real cost**, measured above, and not fixed.
