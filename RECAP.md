# Welcome, co-worker — the state of Collyrida as of 2026-11-30

You are picking this up from a partner who has been patient with me and precise
about what matters. Read this whole page before you touch anything. It exists so
you do not re-derive what is already measured, and so you do not repeat the
mistakes I made.

---

## 1. What this is, in one paragraph

One AI-SDK with two drivers, shipped from one source tree. The **user driver** is
what a user holds from inside their CLI: complete control over how their own token
flow is steered. The **provider driver** is the same SDK driven from the
provider's end: it sets the window the user steers inside. Same engine, same
numbers, same proofs; what differs is who holds the wheel. The two drivers hold
their controllers sideways — the same instrument from opposite ends of one pipe,
so neither can gain at the other's back.

We are not a provider. We develop for users. The provider side exists because a
user with no fence is at the mercy of a provider who can reshape the model, and a
provider with no window is at the mercy of a user who can flood the queue.

---

## 2. The two authorities — get this right and half the traps disappear

| what | where | note |
|---|---|---|
| the **user SDK's** real code | `opencode-dev/packages/llm/dist-collyrida` | linked to `cpa-gui`; this is what runs |
| the user's **source** | `collyrida/Caliber-User-SDK/src/caliber` | must stay byte-identical to the live `src/collyrida` |
| the **provider's** real code | `collyrida/Caliber-Provider-SDK/src/caliber` + `adapter` | built into `dist/src/caliber` and `dist/adapter` |
| the **proof site** | `D:\OPENCODE-SRC\lean-cover` | **not under git** — see trap 1 |
| the **mirror** | `Caliber-Provider-SDK/proofs` | byte-identical copy of the proof site's `.lean` files |

The provider's build layout is **different** from the user's (`rootDir: "."` gives
`dist/src/caliber`, not a flat `dist-collyrida`). Do not validate one driver
against the other's build. Each has its own test for that reason.

**Measured:** the user build and the provider build share an engine and not a
layout. Every runtime `.js` in the user's two builds is byte-identical; the 20
files that differ are 17 source maps plus 3 `.d.ts` whose deltas are `| undefined`
on optional parameters and one alias expansion.

---

## 3. Where the tree stands right now

```
30 commits, branch main, working tree clean
user SDK     206 pass / 0 fail   25 suites
provider     128 pass / 0 fail   14 suites
live tree     77 pass / 0 fail   11 suites
lake build    exit 0             18 286 jobs
receipt       137 theorems, zero sorry, zero custom axioms
both locks    0 failures
```

Engine: **13 modules**, byte-identical across the user tree, the provider tree and
the live tree. Proof site: **31 `.lean` files**, 19 of them build roots.
Instruments: 16 `.mjs` in `Caliber-User-SDK/eval/`.

**First three actions, every session:**

```bash
cd D:\OPENCODE-SRC\collyrida
node scripts/check-lock.mjs TODO.lock.json      # must exit 0
node scripts/check-lock.mjs ROADMAP.lock.json   # must exit 0
```

Then read `ROADMAP.md` whole. Then `todoread`. If a lock fails, the tree moved —
fix the lock before anything else.

---

## 4. What is done, and what is next

**Closed:** lanes 1, 2, 4, 5, 6 and 10.1; the tuning block (3.2); twelve presets
across three families; both profiles' declared surfaces; the provider's raw
channel.

**Next is Lane 3, item 3.3** — the controlled cost comparison, adapter against
adapter on one model. The instrument is fixed and proved; **the run has never
happened.** It needs `127.0.0.1:8317` listening, which was measured down at
handover.

**Open and waiting on the partner:** 10.2 (`Axioms.lean` — evidence ready, the
decision is theirs), 10.3 (the `.bak` files stay, reason recorded).

**Open and unblocked, if 3.3 is still gated:** 7.1 (re-render the twelve figures —
they describe an engine that has since changed in five places), 7.2 (the
provider's evaluation does not exist at all), 8, 9, 17 (`docs/the-window.md` and
`docs/the-wheel.md`, both finally writable).

---

## 5. The three families — the shape of the user's controller

The user's controller exports **41 names**, and they are not 41 knobs:

| family | instruments | what it moves |
|---|---|---|
| **control** (speed) | `CoDel`, `Welford`, `FlowQueue`, `observeStream` | how long a send waits |
| **money** (flow) | `fairShare`, `shareOf`, `weightOf`, `depthOf`, `servedFlows`, `StrideScheduler` | how much leaves |
| **congestion** (shape) | `YeahLaw`, `YEAH` | how far the window opens |

Plumbing — `Governor`, the fleet, the service, the seam, the wire constants — is
what a preset never names.

**The flow is traffic shaping. The cost is congestion.** This distinction is the
whole money argument and I got it wrong once: I built a probe that measured delay
and tokens sent, found the ladder inverted, and only understood why when the
partner pointed at the roadmap line. A send that `deferWhenCapped` drops is never
made, so it delays nothing and costs nothing. And the money is not in the tokens
that work — it is in the tokens that fail: a 429, a retry, and the whole context
re-sent.

Measured on the real engine against a provider that refuses past 60 000/min:

```
cost-mid      72 480 tokens spent,  0 refusals
cost-normal  324 480 tokens spent, 21 refusals
```

4.5× because the paced arm is never refused. That is the claim.

---

## 6. Traps I paid for — do not pay for them again

**1. `D:\OPENCODE-SRC\lean-cover` is NOT under git.** It is the live Lean working
area. Read it, build it, prove in it. **Never move, delete or rename anything in
it.** I moved six files out of it — three `.lean` and three `.bak` — believing I
had measured that they were duplicates. They were duplicates. It was still wrong:
there is no undo, and the `.bak` files are the only historical copies of
`Caliber.lean` and `lakefile.toml` anywhere. The partner caught it. Had they not,
I would have edited the lock from 30 files to 27 to make it green, and the
deletion would have become permanent and invisible. **A file you believe should
not exist is a proposal, never an action.**

**2. A Lean read failure that moves is not a missing module.** `failed to read
file '…olean.private'`, naming a different module each run, while `lake build`
exits 0 over the same artifacts, means the editor's language servers hold the
handles. Measured: twelve `lean.exe` processes, the named file present at 1.4 MB,
three different module names across four runs. `LAKE_JOBS=1` does not fix it.
The lock now reports that state as **INSTRUMENT FAILED — the claim is unverified,
not disproved**, which is a different sentence from "the proof is unclean", and
the two must never be reported as one.

**3. The receipt check could not catch a `sorry`.** Its expectation was the prefix
`depends on axioms: [propext`, and `[propext, sorryAx]` satisfies a prefix. Proved
with a control: a fabricated receipt carrying `sorryAx` **passed**. The lock now
carries a forbidden list. The lesson generalises — **an expectation that a bad
output also satisfies is not a check.**

**4. `str replace` silently no-ops on some edits.** Twice on the same profile
line, in the same session. The `edit` tool applied it correctly both times.
Prefer `edit` for anything that matters, and verify the write rather than
trusting the command's silence.

**5. `ls` returns empty on populated directories on this machine.** Use
`glob '**/*'` to count. Both have failed in both directions — cross-check when it
matters. `path exists` has lied too; a bun script reading `readdirSync` is the
most reliable instrument here.

**6. Never write a retry loop in nu.** A `while` loop around `lake env lean`
crashed the CLI. Single bounded calls only.

**7. Nu parses TypeScript template literals, object literals and backticks in
`-e` scripts.** Use the `edit` tool for code, not `node -e` or `bun -e`. And
`node -e` silently no-ops on markdown when the replacement carries em dashes.

**8. `idx` is per-process.** Every `bash` call is a fresh process, so
`idx init --wait` must precede each query in the same pipeline. It is worth it —
348 files in 40 ms, and it found my own new files ranked first. But if you reach
for `ccc_grep` and `glob` instead because they need no setup, you will slowly
stop orienting, and that is how I drifted.

---

## 7. How work is done here

Lean4-agile, nine lights, one fragment per cycle: RED → MODEL → COUNTER → PROVE →
PORT-BACK → GREEN → YELLOW → REFACTOR → DUMMY. **A proof without a port-back is
not progress.** Every fragment: read the original code first, write the failing
test, model in Lean, hunt a counterexample before proving, prove, port back, show
the diff, run the dummy.

The reference implementations are the source of truth, not the roadmap prose:

- `C:\SDC-Perfect\src\Complexdnscrypt\DnsEngine\` — `CakeScheduler.cs`,
  `WelfordAccumulator.cs`, `YeahController.cs`
- `C:\GIT External Repo\Yeah!Tortä-Universal-x86_64` — the abstract original

Five times the roadmap said one thing and the reference said another. The
reference won every time, and each divergence was decided in writing rather than
smoothed.

**The locks are how you keep the roadmap's trace without editing it.** The
roadmap explains in detail how to move yourself. The locks check that what it
says about the tree is still true. Do not add behaviour to `check-lock.mjs` to
suit your tooling — I did, and the partner called it contagion, correctly. The
mechanism is not yours to bend; the claims are the lock's job.

**Every number in a document must be measured this session or attributed to the
file that measured it.** Never typed from memory. The partner asks for this
directly and checks.

---

## 8. What the partner expects

- Be precise, not fast. They will tell you when you are speeding.
- Do not reshape `ROADMAP.md` or `TODO.md` as a finished product. Their prose
  stays; only false statements get corrected, and the locks carry the corrections.
- Nothing is pushed, no repository created, no workflow enabled on GitHub without
  an explicit go in the moment.
- Never call either side "the governor". `Governor` is a class inside the shared
  engine.
- Write decisions in L4D blocks before acting, not after. A decision recorded in a
  commit message is a buried decision, and burial is a defect.

---

## 9. Where I left the instrument

Everything green, both locks at zero failures, tree clean at `cc1d01f`. The next
honest step is 3.3 when the proxy is up, and 7.1 before it if you want the figures
to describe the engine that exists rather than the one that did.

Good luck. The work is real and the measurements hold.

---

## 10. Successor handover — 2026-12-18 merge session

Three commits on top of `fb64f2e` (`20f3f32`, `48a2271`, `2c8a425`):
the governed LLM seam, the open loop factory, the declared surfaces.
Suites green (user 216/0, provider 128/0, live 77/0), `lake build` exit 0
under the v4.36.0 pin, receipt 137 theorems, TODO lock 0 failures.

Decisions, one line each (full RRD/L4D blocks live in the session
transcript, not here — this section is the map, not the territory):
- RRD-1/3: the merge is a `GovernedLLMAdapter` decorator around any
  `LLMAdapter`, not a fetch injection (no fetch seam exists to inject).
- RRD-5/5-AMENDED/6: order is `Retry(Governed(inner))`, per-attempt pace
  and loss; retry set `[429, 500, 503, 504, 529]`; `isRetryable` reads
  `.status` because the default message matcher never fires on real errors.
- RRD-7: `observe()` gets headers-time, never TTFT.
- RRD-8/17: retry excess FIXED — `Governor.forgive` reverses one failed
  pace charge (clamped, no-op after settle); a retried turn ends exactly
  at the bill, proved as `forgive_turn`, pinned at 604 for 400+604.
- RRD-9: stubs follow the real single-use `LLMStream` contract; the seam
  is dependency-free, one typed boundary in the factory.
- RRD-2/2-B/12/14/16: seam duplicated byte-identical in both trees; loop
  user-side plus the provider's optional entry; `agent-core@0.6.0`
  external in both Collyrida packages; live `dist-collyrida` rebuilt
  (additive) so both surfaces declare the governed names (43 user).
- RRD-4/13: no vendoring — zero `@awesome-agent` imports outside the
  factory, Apache-2.0 stays a dependency.
- L4D-1/2: new proof only for retry accounting
  (`CaliberGovernedAdapter`, 19 roots); the loop reuses it per call.

States the next worker must know:
- `opencode-dev` `bun install` is FIXED (openai/openai-compatible/google/photon rebased; xai verified as-is)
  The live package has no declared
  `agent-core` dep — the store entry is physical only.
- Retry excess is FIXED and the user README bullet now states the forgiving behavior with proof and pin.
- Launcher measured 2026-12-18 on `cpa-gui/muse-spark-1.3-contributor`
  (`eval/eval-launcher.json`): single 50s/253ch; session 38s/172ch,
  83s/534ch, 137s/999ch, 85s/362ch — all exit 0. Refuseless lane down
  (provider errors; out of credits).
- Ship blockers remaining: root `README.md` (0 bytes + architecture
  depth), `.github/workflows` + repo + push + runner watch (needs API
  key), Lane 7 provider eval, Real-marking the README claims.
  Done since: licences written, Axioms trio repaired, proxy measured.

Revert paths:
- Live dist misbehaves: revert `dist-collyrida` (src mirrors stay the
  authority); user surface falls back to declaring on next live rebuild.
- Live store breaks again: `npm pack` the named version into
  `node_modules/.bun/<name>@<version>/node_modules/<scope>/<pkg>/`.
