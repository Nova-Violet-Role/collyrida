<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (English master)

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: «Who holds the wheel pays nothing for the storm.»*

**For people with zero SDK or adapter knowledge.** If you have never
heard the words "SDK", "adapter", "pacing", or "congestion", start
here. Short version first: **Caliber is a controller for AI traffic.**
When your programs talk to an AI, Caliber decides how fast, how much,
and in what order. So you never get refused, never pay for retries,
and never watch a meter.

> Fidelity rules (hold in every translation): measured **numbers** stay
> identical; **commands and code** stay byte-identical; **warnings** keep
> their exact meaning; motto and easter eggs may be freely re-created.

## The guided tour: from zero to governed in ten minutes

You need Bun (the JavaScript runner) and nothing else. Every step below
is one command; each prints a line ending in `OK` when it passes.

**Step 0. Enter the user driver.**

```bash
cd collyrida/Caliber-User-SDK
```

**Step 1. Prove the engine runs (no keys, no network).**

```bash
bun demo/live-collyrida.mjs
```

This runs the toy battery: eight faculties, each checked against a
planted answer. Expect `DUMMY-TOY-OK faculties=8`. Nothing leaves your
machine. The "provider" is a pretend one.

**Step 2. Run the full test suites (still offline).**

```bash
bun test
```

Expect `798 pass / 0 fail`. Then the provider driver:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Expect `126 pass / 0 fail`.

**Step 3. Run the provider proof-of-work battery (still offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Six runs, six `OK` lines. Each one exercises a real faculty against
the shipped build: the governor, the laws, the fleet, retries, MCP,
and the traffic classes. Raw logs of a green run live in
`collyrida/docs/pow/` so you can compare yours line by line.

**Step 4. Take one live turn (needs the `cpa-gui` lane).**

```bash
bun demo/live-collyrida.mjs
```

With a live key this appends two real turns after the toys and prints
`DUMMY-LIVE-OK turns=2`: the bill it measured matches the bill the
provider sent, twice.

**Step 5. Tour every faculty once.** The rest of this file is the
tour: one triple per faculty. What it is, what it does for you, and
the first thing to try. Read top to bottom, or jump to whatever broke.

## The engine, faculty by faculty

### E1 · The Governor: the bill keeper

- **What it is:** the part that counts your tokens and decides how long
  each request waits before it leaves.
- **What it does for you:** you get one bill per turn that matches the
  provider's own count. Never double-charged, never silently more.
- **Try this first:** `bun demo/pow-governor.mjs`. Watch `charged=604`
  match a known bill of 604 exactly.

### E2 · YeahLaw: the window that breathes

- **What it is:** a rule that opens a "window" (how much you may send)
  when the road is clear and narrows it when the road crowds.
- **What it does for you:** bursts go fast and crowds go slow,
  automatically, with no knob to learn.
- **Try this first:** `bun demo/pow-laws.mjs`: `clean=16 afterLoss=…`
  shows the window collapsing on trouble and holding its bounds.

### E3 · CoDel: the queue watcher

- **What it is:** a sensor that notices when requests start queuing and
  adds a small wait *before* the queue forms.
- **What it does for you:** the provider never reaches the point of
  refusing you, because you slowed down one step earlier.
- **Try this first:** same `pow-laws` run: `clean=0ms busy=…ms`
  proves idle traffic waits nothing and queued traffic waits fairly.

### E4 · Welford: the spread meter

- **What it is:** a running measurement of how *variable* round-trips
  are, not just how slow on average.
- **What it does for you:** tells a real queue building apart from one
  noisy sample, so CoDel reacts to truth, not static.
- **Try this first:** same `pow-laws` run: `mean=50.5 var=841.67`
  matches the exact textbook answer for the numbers 1 to 100.

### E5 · CAKE: the fair divider

- **What it is:** the rule that splits your allowed rate between
  traffic classes: foreground gets the most, background half of that,
  measurement probes the least (100 / 50 / 12).
- **What it does for you:** your interactive chat never starves because
  a background job is hungry.
- **Try this first:** same `pow-laws` run: `shares=37037/18518/4444`
  is the exact split of 60,000 tokens three ways.

### E6 · FlowQueue: the departure slots

- **What it is:** a waiting line where each flow gets its own slot, so
  paced requests leave spaced apart instead of in a clump.
- **What it does for you:** no thundering herd. Ten ready requests
  leave one by one, on time.
- **Try this first:** `bun demo/pow-governor.mjs`: `order 12, slot
  1020` shows two requests departing in order, 20 ms apart.

### E7 · The Envelope: your own budget

- **What it is:** your personal ceiling (how many tokens per minute,
  how much burst, how long you'll wait), nested *inside* the
  provider's ceiling. Yours can only ever be smaller, never larger.
- **What it does for you:** you declare "this is all I want to spend"
  and the engine holds you to it. The provider's total still bounds
  the sum, but inside it your freedom is complete.
- **Try this first:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` shows a greedy request being fenced back inside.

### E8 · The Cluster: one ceiling over many machines

- **What it is:** a single budget shared by many processes or servers,
  so ten machines don't each spend the full rate (the "N × budget"
  error).
- **What it does for you:** run a fleet without multiplying your bill
  by the number of boxes.
- **Try this first:** `bun demo/pow-fleet.mjs`: `skew=37037/18518/4444`
  splits 60,000 across three members with nothing left over.

### E9 · The Pool: the failover router

- **What it is:** a list of servers (endpoints) where failing ones get
  voted out for a cooldown, then voted back in, except the last
  healthy one, which never leaves service.
- **What it does for you:** a dead server stops receiving your traffic
  within 3 failures, and you never end up with nowhere to send.
- **Try this first:** same `pow-fleet` run: `2 holds, 3 demotes, 4999
  out, 5000 back` pins the exact threshold and cooldown.

### E10 · The Report: the honest dashboard

- **What it is:** a snapshot of every endpoint plus a Prometheus scrape
  (the standard format monitoring tools read).
- **What it does for you:** operators see what happened. And what has
  no data is *omitted*, never shown as a lying zero.
- **Try this first:** same `pow-fleet` run: `fresh=0 rows` proves a
  fresh pool reports nothing rather than fake numbers.

### E11 · The Tins: three traffic classes

- **What it is:** every request wears one of three labels: *interactive*
  (foreground chat, pace-free by default), *bulk* (background work,
  always paced), *probe* (tiny measurement pings, many and thin).
- **What it does for you:** one word, the label, cascades the whole
  chain: weight, share, rate, wait, slot. Say what the traffic *is*
  and the engine treats it accordingly.
- **Try this first:** `bun demo/probe-tin.mjs` (provider driver):
  `interactive=100/4 bulk=50/8 probe=12/16` names every class.

### E12 · The Retry Adapter: the polite second try

- **What it is:** a wrapper that re-sends a failed request on exactly
  the failures worth retrying (429, 500, 503, 504, 529), waiting twice
  as long each time, and always obeying the server's "retry after"
  hint.
- **What it does for you:** transient hiccups heal themselves; a `400`
  (your mistake) is never retried, so bad requests fail fast.
- **Try this first:** `bun demo/pow-retry.mjs`: `3 calls, ok` shows
  two failures turning into one answer.

### E13 · Loop retry: second chances for whole turns

- **What it is:** when an AI agent runs a multi-step turn and a step
  fails in a retryable way, the loop re-runs the turn (up to 3 attempts).
- **What it does for you:** a 429 in the middle of hard thinking
  doesn't throw the thinking away.
- **Try this first:** same `pow-retry` run: `recovered after 2 calls,
  wall=…ms` proves a 3-second server hint was honored, not ignored.

### E14 · Seam retry: second chances for single sends

- **What it is:** the same retry idea one layer down: a single send
  that hits 429/500/503/504/529 is re-paced and re-sent (up to 2
  retries), forgiving the failed attempt's budget first.
- **What it does for you:** even callers with no loop get transport
  retry. And the layering is strict (loop retries turns, seam
  retries sends), so worst case is 3×3 paced sends, never a hammer.
- **Try this first:** same `pow-retry` run: `429-then-200 answers in 2
  attempts` against a local stub server.

### E15 · The Errors: failures with names

- **What it is:** every failure carries a typed name (`429`, `timeout`,
  `connection refused`…) instead of a mystery string.
- **What it does for you:** your code can tell "try again later" from
  "fix your request" by reading the name.
- **Try this first:** `bun test test/caliber-errors.test.ts` (user
  driver). 100% of the error file is covered by tests.

### E16 · The Service: the engine room door

- **What it is:** the single object everything above hangs from,
  built on the Effect library (fancy promises with superpowers).
- **What it does for you:** one door to knock on: pace, settle,
  forgive, stats. Everything in E1–E15 answers through it.
- **Try this first:** every probe above knocks on this door; there is
  no separate step, which is the point.

## The adapter: where the engine meets the AI

### A1 · The seam fetch: every request, governed

- **What it is:** a wrapping of the ordinary web-request function: pace
  first, claim a queue slot, send, measure the round trip, count any
  refusal.
- **What it does for you:** drop it in where the plain function was
  and every request through it is shaped. Nothing else changes.
- **Try this first:** the toy battery's first faculty: `bun
  demo/live-collyrida.mjs` prints the seam check before anything live.

### A2 · The governed model: the bill watcher

- **What it is:** a wrapping of an AI model object that reads the
  provider's own token count after each turn and settles exactly that.
- **What it does for you:** the "one bill per turn" promise (E1) holds
  even when the request estimate was wrong. The provider's number
  wins, always.
- **Try this first:** the billing figure. Open
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed,
  turn after turn.

### A3 · The factories: one line to a governed client

- **What it is:** `createCaliberProvider` and
  `createCaliberCompatibleProvider`: give them a key and an address,
  get back a client with the whole engine attached.
- **What it does for you:** the ten-second adoption path. One import,
  one call, governed.
- **Try this first:** `bun demo/pow-retry.mjs` builds one against a
  local stub. Read those 20 lines. They're the whole tutorial.

### A4 · The Anthropic adapter: a second dialect

- **What it is:** the same seam, speaking the Anthropic message shape
  instead of the OpenAI one.
- **What it does for you:** switch providers without switching
  controllers.
- **Try this first:** `bun demo/explore-5-fringe.mjs` (user driver).
  The smoke test constructs it and checks its shape. (No live turns
  yet: direct-Anthropic calls await an explicit go.)

### A5 · The stream parsers: readers of the wire

- **What it is:** translators that turn the provider's streaming bytes
  (Server-Sent Events) into clean text pieces, thinking pieces, and
  finish reasons across OpenAI, OpenAI-compatible, and Anthropic.
- **What it does for you:** the thinking chain arrives whole and in
  order (the plain OpenAI path loses it entirely: 0 of 2 runs in our
  measurements).
- **Try this first:** `bun test test/caliber-wire.test.ts`. The wire
  format pinned piece by piece.

### A6 · The governed loop: an agent that paces itself

- **What it is:** an AI agent loop (think → act → observe, repeat)
  with the governor inside: every step paced, every failure forgiven
  or retried.
- **What it does for you:** long agent runs that neither hammer the
  provider nor die on the first 429.
- **Try this first:** `bun demo/explore-R2-loop-reducer.mjs`. Seven
  real loop events folding into visible state.

### A7 · The governed LLM adapter: the loop's accountant

- **What it is:** the piece inside the loop that paces before each
  step, forgives failed steps, and taps the stream for measurement.
- **What it does for you:** steps that bought nothing cost nothing.
- **Try this first:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Pace/forgive/tap, each
  pinned.

### A8 · The chat reducer: conversation as clean state

- **What it is:** a tiny state machine that folds a stream of chat
  events (text, thinking, tool calls, finish) into one tidy
  conversation object.
- **What it does for you:** whoever renders the chat reads one object,
  not a storm of events. (Proved correct in Lean, all 20 theorems.)
- **Try this first:** the R2 probe above ends with text present, usage
  exactly 10 in / 20 out, state idle-and-done.

### A9 · MCP over stdio: tools on your own machine

- **What it is:** a client for the Model Context Protocol that talks
  to tool servers through standard input/output (the classic way
  programs talk to each other).
- **What it does for you:** your agent can call local tools. And the
  client shrugs off garbage lines, even 50 of them mid-conversation.
- **Try this first:** `bun demo/pow-mcp.mjs`: `call(20,22)=42`
  through deliberate noise.

### A10 · MCP over HTTP: tools on the network

- **What it is:** the same protocol over web requests, with sessions:
  the server hands out a session id, the client carries it, rotations
  are adopted exactly.
- **What it does for you:** remote tools. And if the server forgets
  your session, the client reconnects once and replays once, then
  either answers or tells you honestly. (Proved in Lean, 11 theorems.)
- **Try this first:** same `pow-mcp` run: `404 once → recovered
  39+3=42`.

### A11 · JSON-RPC: the envelope under MCP

- **What it is:** the message format MCP is written in: every message
  has an id, a method, and parameters; answers match by id.
- **What it does for you:** nothing directly. It's the paper the
  letters are written on. It's covered here so the tour is complete.
- **Try this first:** `bun test test/caliber-mcp.test.ts`, the
  `JsonRpcClient` section.

### A12 · The MCP bridge: server tools as agent tools

- **What it is:** the join between the two worlds: it discovers an MCP
  server's tools and re-presents each as a plain agent tool with a
  name, a description, and an `execute` button.
- **What it does for you:** point at a tool server, get usable tools.
  No glue code.
- **Try this first:** same `pow-mcp` run: `discovered toy_add,
  executed 40+2=42` end to end.

## The subsystems: the engine's back rooms

These ten do the quiet work. Each is tested, several are proved in
Lean, and none needs your attention until it does.

### S1 · Agent config & permissions: who may do what

- **What it is:** agent identities plus a permission system (exact and
  wildcard matches) that decides which agent may call which tool.
- **What it does for you:** many agents, one tool rack, no accidents.
- **Try this first:** `bun test test/caliber-agent.test.ts`.

### S2 · Context: fitting the past into the window

- **What it is:** builders, compactors, estimators, and pruners that
  measure conversation text and squeeze it to fit the model's limits.
- **What it does for you:** long sessions don't explode. The past is
  compressed by measurement, not chopped by panic.
- **Try this first:** `bun test test/caliber-estimator.test.ts`.

### S3 · Hooks: tripwires on events

- **What it is:** small functions that fire when things happen (a tool
  called, a turn finished) and may allow, modify, or stop them.
- **What it does for you:** guardrails you write once and forget.
- **Try this first:** `bun test test/caliber-hook.test.ts`.

### S4 · LLM stream & types: the shapes of answers

- **What it is:** the shared vocabulary for "what an AI answer looks
  like" (text pieces, thinking pieces, usage counts).
- **What it does for you:** every adapter speaks the same answer
  language, so swapping providers never rewrites your code.
- **Try this first:** it runs inside every streamed eval. Nothing
  separate to try, which is the point.

### S5 · Memory: things the agent remembers

- **What it is:** stores (files or Postgres) plus relevance search, so
  an agent can file memories away and find the right one later.
- **What it does for you:** yesterday's hard-won fact is today's
  one-line lookup.
- **Try this first:** `bun test test/caliber-memory.test.ts`.

### S6 · Schema: the shape of shapes

- **What it is:** type definitions only. No behavior, nothing to run.
- **What it does for you:** the rest of the code agrees on what a
  thing looks like. Listed so the tour omits nothing.

### S7 · Skills: knowing which talent fits

- **What it is:** a detector that matches a task to the right skill,
  and a registry that holds all skills.
- **What it does for you:** the agent picks the right talent for the
  job instead of using one hammer for every nail.
- **Try this first:** `bun test test/caliber-skill.test.ts`.

### S8 · Storage: tools with a memory of their own

- **What it is:** file and task tools backed by real storage, plus
  migration of old memories into the new shapes.
- **What it does for you:** tool results persist and survive upgrades.
- **Try this first:** `bun test test/caliber-storage.test.ts`.

### S9 · Tools: the rack everything hangs on

- **What it is:** the executor that runs tools, the registry that
  lists them, and middleware (permissions, whitelists) that guards
  them.
- **What it does for you:** one safe rack: register a tool once, call
  it from anywhere, guarded everywhere.
- **Try this first:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · The loop pieces: think, act, check

- **What it is:** the agent loop broken into named phases: think,
  gather, execute, verify, plus the state they share.
- **What it does for you:** each phase proved separately in Lean
  (core, state, steps), so the whole loop stands on checked parts.
- **Try this first:** `bun test test/caliber-loop.test.ts`.

## What this file does not cover (on purpose)

- **The proofs themselves**: 615 theorems over 46 roots, receipted.
  Start at `Caliber-Provider-SDK/proofs/METHOD.md`, then read the Lean
  files the ledger rows cite. This Noob tells you what each faculty
  *does*; the proofs tell you it *must*.
- **The money argument**: why shaping saves real cash. That's the
  main README's story (the Midas Bank frame), and this file refuses to
  compress it into a paragraph.
- **Production tuning**: the seven config values and their
  derivations live in `TUNING_DERIVATION` (`types.ts`) with one
  derivation per field. Copy nothing blindly.

## Easter eggs (the toured ones)

This translation carries the shared figure set (13 + 7 SVGs, each
regenerable from its printed command). And somewhere in this repo a
bank counts futures you never signed away. The hidden eggs are not
listed here. Happy hunting.

---
*English master · fidelity: numbers frozen · code frozen · warnings
exact · motto and eggs free · translated once per speech under these
rules.*
