<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Feature exploration. Behavior, piece by piece

**Dated working record, 2026-12-22** (kept as measured then). A
partner-directed battery: run each
feature through planted scripts against the shipped build, write down what
it does, and name the gaps before a review does. Probes in
`Caliber-User-SDK/demo/explore-*.mjs`; every line below names its probe and
prints its numbers there too. Nothing here is typed from memory.

## §1 Congestion laws (`explore-1-laws.mjs`, EXPLORE-1-OK, 5 exps)

**YeahLaw.** Forty clean samples: slow-start doubles to the 16 ceiling.
Forty queueing samples: `competing`. One loss: `recovery`, window to 1.
Range held 1..16 throughout; loss strictly shrinks. **Gap:** the steady
`yeah` mode never fired on this script. The mode exists in the type and
the suites may cover it, but this probe never saw it. A review asking
"where does steady-state yeah show up?" currently gets pointed at the
suites, not at a run.

**CoDel.** Clean link paces 0 ms; queueing link 825 ms; NaN/negative/zero/
Infinity readings leave the pace exactly unchanged (poison refused, last
good baseline kept). **Honest non-finding:** 32 sigmas pace identically
(825 ms) at this level. The November 32-sigma defect lived in the
governor's composition (governor 0 ms vs 3-sigma 93 ms), not in
`CoDel.paceDelayMs`. A reader comparing the two numbers must know which
layer each belongs to; they are not the same instrument.

**CAKE.** Pool 60000 across interactive/bulk/probe splits exactly
37037/18518/4444 (sum 59999. The flooring leftover 1, same theme as
`Cluster.split`). Empty flows → empty map; zero pool → 0/0/0, no NaN, no
throw. No gap found: the edges are total.

**Welford.** Stream 1..100: mean exactly 50.5, sample variance exactly
841.67. One sample → variance 0. Fifty 100s plus one 10000 moves the mean
by 194.1. Bounded, and the bound is now a number rather than an
adjective. Reset returns zeros. (The probe's first draft asserted 833.33,
the population form; the engine's 841.67 was right and the draft was
wrong. Recorded because the mistake is the interesting part: the sample
form is load-bearing and the probe now pins it.)

**Derived target, observed behaviorally.** Same CoDel, two histories: the
clean link starts pacing at 200 ms, the noisy link at 750 ms. The spread
moves the target. The Welford prize, seen from outside rather than
asserted from inside.

## §2 Tins and envelope edges (`explore-2-tins.mjs`, EXPLORE-2-OK, 5 exps)

**The exemption is exact.** Same forced budget (1000/min, zero burst):
`interactiveNeverPaced: true` paces exactly 0 ms; `false` paces 10000 ms.
No partial exemption, no rounding.

**THE finding: shares are arrival-ordered, not class-prioritized.** Each
flow's bucket starts full at its arrival-time share (`governor.ts`
`bucket()` initializes once; `shareOf()` splits only across active
flows). Three flows, one starved pool, interactive first: **0 / 10000 /
10000 ms**. Same three, probe first: **0 / 0 / 0**: the early probe takes
the whole pool and the late interactive rides free. Tin weight
differentiates only among simultaneously active flows; arrival order
dominates class. Both triples are pinned in the probe: if the engine ever
rebalances on join, it trips. Open design question for the review: a
reviewer asking "can a flood of early probes starve interactive?" gets an
honest "yes, until their buckets drain". Refill caps at the current
share, but the head start is real.

**Envelope edges are total.** `undefined` returns the fence by reference;
`{}` changes nothing; zero patience nests to 0; zero budget nests to 0 and
paces a finite (capped) 10000 ms. No throw, no Infinity, no NaN anywhere
on the degenerate inputs.

**The envelope binds, directionally.** 120 planted turns under a frozen
clock: fence total 868576 ms, nested-10k total 870000 ms. Nested paces
more, as specified; the margin is thin because neither bucket drains on a
frozen clock. Magnitude belongs to the presets probe (already measured
there); this experiment owns the direction.

## §3 Retry and refusal (`explore-3-retry.mjs`, EXPLORE-3-OK, 6 exps)

**The factory path retries sends since R-3 (2026-12-22).** Before: stub
429-then-200 took exactly 1 attempt and threw. The second answer sat
untaken, which is why every live turn then showed attempts=1. Now the seam
re-paces and re-sends on the proved set (default maxRetries 2): 429-then-
200 answers in 2 attempts; persistent failure throws `APICallError` intact
after 3. Layering, pinned: the LOOP retries turns, the SEAM retries sends
(worst case 3×3, every send paced and backed off). Each failed attempt is
drained, forgiven, and loss-counted; Retry-After is honored above the
proved backoff. The shared set and delay live in `llm/retry-adapter.ts`
(`RETRYABLE_STATUSES`, `retryDelayMs`), used by both layers. Proved in
`CaliberRetry.lean`, single source in TS.

**Our `RetryLLMAdapter` works and is exact.** Flaky inner (429, 429, ok):
3 calls, answers, backoff 0.96/2.04 ms against a 1 ms base (×2 with
jitter, as designed). A 50 ms `retryAfterMs` hint is honored with exactly
50.00 ms (`max(computed, hint)`). Inner throwing 400: throws after 1 call,
no retry. `parseRetryAfterMs`: 120 s → 120000 ms, HTTP-date → ~4348 ms
for a 5 s headstart, garbage and missing → `undefined` without throwing.
Total on every input tried.

**Gap, FIXED by R-1 (2026-12-22).** Ours *was* unplugged: the governed
loop wrapped agent-core's external adapter. `CaliberRetry.lean` proves
exactly our class, so the loop now imports ours. Distinguishing probe
(`demo/explore-R1-loop-retry.mjs`): a 3000 ms retry-after hint the
external adapter ignored (wall 963 ms) is honored (wall 3002 ms).
Typecheck clean; the one cast follows the file's own boundary pattern
(retry is event-transparent; our `StreamEvent` superset adds the
reasoning variants). Mirrored byte-identical to all three trees; loop
tests 56/0, provider 129/0, sync 4/0. A review asking "which retry
adapter runs in production?" now gets: ours, proved in
`CaliberRetry.lean`. Two trails from the fix: the first RED (empty
output, 1 call) was the probe's own stub missing `forgive`, not the
product swallowing errors; and the fork drift is exactly two event
variants, now documented at the cast.

## §4 Pool, cluster, report (`explore-4-fleet.mjs`, EXPLORE-4-OK, 7 exps)

**`pick()` is sticky first-healthy, not round-robin.** Six consecutive picks
return the same endpoint (`after2=[a]`, `after3=[b]`, `at5000=[a]`). Failover
moves the stick; nothing rotates it. A review asking about load distribution
gets this sentence: there is none inside one pool. Affinity by default,
failover on loss.

**Threshold and cooldown are exact.** 2 losses hold, the 3rd demotes; out at
4999 ms, back at 5000 ms. The last healthy endpoint serves alone through 50
losses on a frozen clock. (First draft advanced the clock and went RED. The
demoted endpoint's cooldown expired mid-churn and the sticky pick returned
it. The RED was the experiment's error, and it is what proved the stickiness
above.)

**Split edges are total.** Skew 37037/18518/4444 sums 59999 (the flooring
leftover again. CAKE, split, same 1). Empty weights → `[]`; zero budget →
`[0, 0]`; single weight takes the whole 60000. Nothing throws, nothing NaNs.

**Report omits, never zeroes.** Fresh endpoints contribute no rows (0, not
0-valued rows); an empty snapshot roots at `null`; the empty scrape is 2
lines. The `absent_is_not_zero` theorem holds behaviorally.

**Preferred pick** is honored healthy and falls back demoted (`b` → `a`).
No gap found in this section: every edge answered, every answer pinned.

## §5 Subdirs, anthropic, MCP (`explore-5-fringe.mjs`, EXPLORE-5-OK, 6 exps)

**Wiring survey, static** (relative-import refs from `src/`, `test/`;
`adapter/` enters via package subpath, so 0 relative refs is correct there):

| subdir | files | src refs | test refs | verdict |
| --- | --- | --- | --- | --- |
| agent/context/hook/llm/mcp/memory/schema/skill/storage/tool/loop | 1–8 | 1–18 | 0–8 | wired |
| adapter | 10 | 0 (subpath) |. | entry point, correct |
| **ui** | 3 | **0** | 1 | **dormant**: only its own test imports it |

**Gap, WORKING by R-2 (2026-12-22). With the prescription corrected.**
`ui/` is not dead code awaiting deletion: it is the only chat reducer in
the tree (agent-core has none), proved in `CaliberChatReducer.lean`, and
`demo/explore-R2-loop-reducer.mjs` now feeds it 7 events from a real
governed-loop run. Text folds, usage lands exactly 10/20, final state
idle/done. Our event set is a strict superset of the emitter's (adds
`reasoning:delta`), so no cast was needed and none was added. What remains
open is product adoption: neither the loop nor the reducer has a product
caller yet (dummies/tests/probes only). That is architectural future work
, a CLI/GUI consumer. Not a code fix, and inventing a caller to satisfy
a wiring metric would have been the wrong move. The reducer works; it
waits on its consumer, honestly.

**Anthropic smoke:** constructs on a dummy key, exposes `stream`, no
network touched. The path is shaped right; a live key never ran through
it here.

**Stdio MCP under noise: green.** Toy server (`demo/toy-mcp-stdio.mjs`,
committed fixture) emits a startup noise line, a valid-JSON non-message,
and 50 noise lines mid-conversation: list returns the 1 tool, call
computes 20+22=42. Line skipping, including valid-JSON garbage, holds
under volume. That half of RR-32 is now proved, not merely handled.

**HTTP MCP rotation works; expiry RECOVERS since R-4 (2026-12-22),
proved in Lean.** Session trace `[none, s1, s2]`. The client adopts each
rotation exactly. Then the server forgets the session: the client
reconnects once and replays once: `demo/explore-R4-mcp-recovery.mjs`
(2 then 42 across the expiry), bounded (persistent 404 throws after
exactly 2 calls, never loops). The model is 11 new theorems in
`CaliberMCP.lean` (`classify_*`, `attempts_le_two`, `recover_*`),
receipted and mirrored; full `lake build` green (18336 jobs). Rules the
model pins: only 404-with-session recovers (401 never loops), the
handshake never recovers, replay carries a fresh id. RR-32's second half
is closed. Upstream checked per the partner's steer
(`awesome-agent-sdk/packages/mcp-client`): no recovery there either, no
HTTP client tests at all. Ours leads, and the fork drift is exactly the
recovery plus `CLIENT_VERSION` 1.0.0 vs 0.1.0 (pre-existing, left).
