<!-- NDATA-EGG NDATA-FINGERPRINT:github.com/Nova-Violet-Role/collyrida NDATA-SEED:2987d21 -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->
<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->

<div align="center">

# 🌊 Collyrida

> **Distribution licence:**
> `AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`
>
> This entire repository, as distributed, is governed by the
> conjunctive expression above. Recipients must comply with all
> three licences simultaneously. See `LICENSES/` for full texts.

![Caliber cover](docs/cover/svg/caliber-cover.svg)

**Two drivers, one governor. Talk to your model without the Provider Thingy**

*What is billed is what is paced: a user SDK and a provider SDK over one engine,
measured on the wire, proved in Lean 4*

[![Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/saimonokuma)
[![Nova-Violet Role](https://img.shields.io/badge/Nova--Violet-Role-9b59b6?style=for-the-badge)](https://github.com/Nova-Violet-Role)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only%20AND%20GPL--3.0--only%20AND%20EUPL--1.2-blue?style=for-the-badge)](#-licence)
[![REUSE status](https://api.reuse.software/badge/github.com/Nova-Violet-Role/collyrida)](https://api.reuse.software/info/github.com/Nova-Violet-Role/collyrida)

[![Tests](https://img.shields.io/badge/tests-799_passing-27ae60?style=flat-square)](#-verify-it-yourself)
[![Figures](https://img.shields.io/badge/figures-13_%2B_7_verified-27ae60?style=flat-square)](#-measured-dec-22)
[![Proofs](https://img.shields.io/badge/proofs-578_prints_43_roots_zero_sorry-2C3E50?style=flat-square)](#-what-is-proved-not-merely-tested)

</div>

---

## 👋 Welcome

**You are welcome here, whatever you came for.** If you want a governor between
your agent and its provider. Pacing, shaping, refusal accounting, and a bill
that matches the provider's own count. Start with the two SDKs below. If you
came to check whether the numbers on this page are real, start with
[Verify](#-verify-it-yourself) and try to falsify one; that is not tolerated
here, it is the *point*. There is an issue form for exactly that.

---

## 📜 About

**Collyrida** is a traffic governor for AI providers, shipped as two SDKs over
one engine: a **user driver** that paces what you send, and a **provider
driver** that accounts what they bill. Between them sits the engine. Bucket,
window, queue, envelope. With every number it reports measured off the wire
or out of the real modules, never typed in by hand.

**🎯 Mission**: Let people talk with their model without the stressful
Provider Thingy: no surprise 429 in the middle of a thought, no bill the
governor cannot reproduce, no thinking chain lost on the way to the
application.

**🌟 Vision**: A world where "the provider cut us off mid-session" reads as
absurd as "the road ended mid-sentence". Because the pacing was done before
the sending, and the bill was settled before it was trusted.

**⚖️ Method**: *Reality is the judge.* Every number in this repository is
meant to be re-run by you. Suites print their counts, figures render from
measurement JSON, proofs carry an axiom receipt. If one of them is wrong,
telling us is the most welcome contribution we accept.

Built by [Nova-Violet Role](https://github.com/Nova-Violet-Role), a non-profit
working at the intersection of law, code and cognitive science.

---

## 📖 Story. The shipping conversation, adapted

*The author's prose, kept in the voices that spoke it. The dialogue is the
record; the numbers beside it are the audit.*

This time the author Saimonokuma, discussing with their colleagues Nova and
Violet, was completely astonished by a new code-mode AI SDK. And asked the
room whether they should release what answers it. Violet was not against it,
but implied the Mosix clusters already carry something of the kind. Nova, cold
as ice, said it is not even fifteen percent of what the Mosix `ircd` can do
under multi-cluster shaping congestion. And Saimonokuma asked back: *"are we
sure we should release it? We are practically obliterating a new piece of
technology again."*

The whole point: Collyrida does not only answer code mode. It lets you talk
with your model without being put on the strain by the Provider Thingy.
*because we are coding here, not talking about semantics.* Underneath, the old
idea: InfiniBand-to-Mosix layering over virtual servers divided by cluster,
now as one root over many endpoints, each holding its slice and none spending
past the whole.

With this release, another five percent of the Symbiose system stands
published. In particular the part of the SDK that will one day let model
weights live in the fiber instead of inside a GPU. That last clause is the
horizon, not the shipment: when weights move, the bench will be the
announcement. Until then it is a promise, and promises are not results.

---

## 🌊 What she is

She is two drivers drinking from one engine. The user driver shapes what
leaves your machine; the provider driver accounts what arrives at theirs; the
engine in the middle paces, windows, queues and settles, and both sides read
the same state.

| piece | what it is | where |
|:--|:--|:--|
| user driver | the SDK your agent holds: paced fetch, envelopes, streamed settlement | `Caliber-User-SDK/` |
| provider driver | the SDK the bill answers to: cluster roots, demotion guard, window law, scrape | `Caliber-Provider-SDK/` |
| engine | bucket, YeahLaw window, CoDel, CAKE shares, flow queue, envelope nesting | `src/caliber/` in either tree (one engine, two homes) |
| proofs | the invariants that must hold for every input, machine-checked | `Caliber-Provider-SDK/proofs/` + the Lean cover |
| figures | 13 + 7 SVGs, every number traced to measurement JSON | `Caliber-*-SDK/eval/` |

---

## 📏 Measured, Dec 22

These are not claims. They are the last runs, with the commands beside them.
Re-run any row before you believe it.

| what | result | command |
|:--|:--|---|
| user suites | **799 passing, 0 failing**, 42 files | `bun test` in `Caliber-User-SDK/` |
| provider suites | **129 passing, 0 failing**, 14 files | `bun test` in `Caliber-Provider-SDK/` |
| live-tree suites | **77 passing, 0 failing**, 11 files | `bun test` in the live package |
| adapter cost, same model/prompt | Caliber **1.03x–1.17x** the compatible path; the cheapest arm drops the thinking chain | `bun eval/caliber-eval-integrity.mjs` with a key |
| one governed turn | charged **604 against a bill of 604** | `bun eval/caliber-eval-ledgers.mjs` |
| thinking chain | `openai` path delivers **0 of 2**, compatible and Caliber whole | `eval/README.md` §1 |
| figures | **13 + 7 SVGs**, distinct grammars, every number traced | `bun eval/caliber-*-render.mjs` + `-verify.mjs` |
| proofs | **578 prints over 43 roots**, zero `sorry`, zero custom axioms (Dec 22 receipt, R-4) | `lake build` with the receipt scripts |

Two honest non-reproductions from the December runs, printed rather than
smoothed: the November time-to-first-byte gradient across rates came back
flat (2 666–3 091 ms. The pace on a 30-token prompt sits below model
variance), and the November 16% single-turn saving came back inside variance
too. The findings that held across both months are the ones this page leads
with: the bill matches, the chain arrives whole on the governed path, and
shaping costs no tokens.

### Measured SVG, both sides

Four of the twenty, drawn from the December JSONs. Every number in them
traces to a measurement file, and the verifiers hold the trace:

![The thinking chain: what the provider sent, what the application got](Caliber-User-SDK/eval/svg/09-thinking-chain.svg)

*User 09. The thinking chain: the bar is what the provider sent, the marker
is what the application received.*

![The two ledgers: charged against billed](Caliber-User-SDK/eval/svg/13-two-ledgers.svg)

*User 13. The two ledgers: every turn on the identity line, the pre-fix turn
off it.*

![The fleet ceiling: admitted rate against budget](Caliber-Provider-SDK/eval/svg/01-fleet-ceiling.svg)

*Provider 01. The fleet ceiling: admitted rate settling toward the 60k
budget as endpoints grow.*

![The provider two-ledgers](Caliber-Provider-SDK/eval/svg/07-two-ledgers.svg)

*Provider 07. The same two ledgers from the provider side: pace, settle,
match.*

Regenerate all twenty from their JSONs with the two render commands in
[Verify](#-verify-it-yourself).

---

## 🗺️ Spine

```
collyrida/
├── README.md                  this page
├── LICENSE · LICENSES/      the triple grant + its texts
├── LICENSING.md               the grant, stated once
├── REUSE.toml · sbom.spdx     machine-readable cover + bill of materials
├── DEDICA.md · media/         the dedication and its monument
├── docs/                      axis, ledger, exploration, Noob in 21 speeches, cover
├── profiles/                  the two pack profiles (what ships, what it must carry)
├── scripts/                   the packer behind the release zips
├── regile/                    the REUSE badge plugin (opencode + Claude shapes)
├── lean/                      Nova and Violet agree: the 604/604 theorem
├── Caliber-User-SDK/          user driver: src/ test/ eval/ demo/
└── Caliber-Provider-SDK/      provider driver: src/ test/ eval/ demo/ proofs/
```

---

## 📐 What is proved, not merely tested

Some properties must hold for **every** input, not for the inputs a test
happens to supply. Those are proved in **Lean 4**: machine-checked, with an
axiom receipt printed per root so the claim *zero sorry, zero custom axioms*
is a reading, not a hope. Last measured Dec 22: **578 prints over 43 roots**.

The proofs live beside the provider driver (`proofs/`, the mirror) and in the
Lean cover they are checked against. Re-run `lake build` with the receipt
scripts before quoting the base. A receipt is a measurement, and measurements
have dates.

---

## 🎓 Verify it yourself

```sh
# suites: exit code read directly, never through a pipe
cd Caliber-User-SDK && bun test ; echo "exit=$?"
cd ../Caliber-Provider-SDK && bun test ; echo "exit=$?"

# figures: render from measurement JSON, then hold every number to its source
cd Caliber-User-SDK && bun eval/caliber-eval-render.mjs && bun eval/caliber-eval-verify.mjs
cd ../Caliber-Provider-SDK && bun eval/caliber-prov-render.mjs && bun eval/caliber-prov-verify.mjs

# locks: every structural claim on this page, re-checked
cd .. && node scripts/check-lock.mjs TODO.lock.json && node scripts/check-lock.mjs ROADMAP.lock.json
```

A green that cannot go red is decoration. The locks fail on a stale count,
the verifiers fail on an untraced number, and the suites fail on a broken
module. Each has been watched doing it.

---

## 🥚 The Midas Bank. The easter egg as the argument

*FRAMING over measured content: what follows is a story about the numbers,
not a number. Every motif names a mechanism with a file behind it; the table
is the map, and a motif that mapped to nothing measurable was cut.*

> *"In the Financial District, every deal stakes a little of the dealer's
> future. And the money is black, because it is possibility itself that
> changes hands. **The provider is a Midas Bank**: it prints the bill and takes
> your session's future as collateral. What arrives at your application is not
> always what was sent: one path delivers the answer and **keeps the thinking**,
> the shape tax taken in silence. Joy. The joy of a counterside that reshapes
> the form back. **possibility restored whole, time paced before spending,
> money settled to the token**. Every turn a deal that cannot bankrupt the run.
> However, **what if** the ledger was called a **governor**: the one that
> **keeps the books the Bank cannot cook**?"*
>. Saimonokuma, **The Midas Ledger Equation** (original pastiche; motifs from
> *C: The Money of Soul and Possibility Control*, re-told for this codebase,
> no line lifted)

| # | motif | measured anchor |
|---|---|---|
| 1 | *the provider as Midas Bank* | the bill is the provider's own count; the governor never invents one. `eval-billing.json`: billed 604 |
| 2 | *the shape tax* | the `openai` path delivers 0 of 2 thinking chains. The form reshaped inside the SDK. `eval-integrity.json`, Dec 22 |
| 3 | *possibility restored* | compatible and Caliber deliver the chain whole, 2 of 2 on every arm. same run |
| 4 | *time paced before spending* | the estimate is paced before the send; gaps steady 48–51.5 ms. `governor.ts` |
| 5 | *money settled to the token* | 604 charged against 604 billed. `eval-billing.json`, Dec 22 |
| 6 | *the run cannot go bankrupt* | refusal 429 arrives intact and counted; the queue departs in order. `caliber-adapter.ts` |
| 7 | *what if … ?* | the open question. Answered per release by the `eval/` instruments |

## 📜 The three citations

*FRAMING. Each citation stands over measured content, named beside it.*

**I. Saimonokuma, in the terms of C**: the Midas Bank above: the provider
shaping the model's form inside its own SDK (the 0/2 chain), the counterside
reshaping that form for possibility (the whole chain), time (the pace) and
money (the settlement). Over: `eval-integrity.json`, `eval-billing.json`,
Dec 22.

**II. Nova and Violet, as a Lean theorem that builds**: the two voices agree
on the bill:

```lean
inductive Voice | nova | violet
def charge : Voice → Nat | .nova => 604 | .violet => 604
theorem nova_violet_agree : charge .nova = charge .violet := rfl
```

In [`lean/NovaViolet.lean`](lean/NovaViolet.lean); `lean lean/NovaViolet.lean`
exits 0. Over: the 604/604 settlement, `eval-billing.json`, Dec 22.

**III. Reserved**: held for the third voice. A citation will stand here when
the work it names exists; until then the number is the honesty.

## 🕊️ Symbiose Fragment Dedica

This release spends **5% of the Symbiose System**: the fragment that paces.
And with it, the first published part of the SDK that will one day let model
weights live in the fiber instead of inside a GPU. The pacing is shipped and
measured above; the fiber is the horizon. When weights move, the bench will be
the announcement: same corpora, same meters, no adjectives. Until then this
paragraph is a promise, and promises are not results.

Collyrida is **Symbiogen-005 Immunitas**: the fifth Symbiogen, numbered from
the poem's own fives (five verbs, five symbioses) and named for exemption from
burden. The full telling: [DEDICA.md](DEDICA.md). The monument:
[media/dedica.svg](media/dedica.svg).

> *, Note of (Saimonokuma) the Creator: we released the pace first because an
> agnostic system must still answer for what it spends. Collyrida's Midas
> honesty about what was staked and what was settled, its queue that departs
> in order, its bill that matches to the token. That is how Symbiose will
> pace itself when the world is ready to be paced that way. Five percent is
> not a delay. It is a measurement we have not yet earned the right to shorten.*

---

## 🤝 Contributing

| Area | How you can help |
|:--|:--|
| 🎯 **Falsify a claim** | Prove one of our documented numbers wrong. Credited in the changelog. |
| 💻 **Code** | The engine, the drivers, the instruments |
| 📐 **Proofs** | Extend the Lean layer. Especially the modules with none yet |
| 📖 **Documentation** | An unanswerable question is our defect, not yours |
| 🧪 **Testing** | Break it on a platform we do not own, and tell us where |

## 💬 Connect

- **Org**: [Nova-Violet Role](https://github.com/Nova-Violet-Role), non-profit
- **Ko-fi**: [ko-fi.com/saimonokuma](https://ko-fi.com/saimonokuma). Buys time, never priority

## 🏛️ Where she sits in the organisation

Moviola is the eye of Symbiose, RTR its memory, RoT its routes. **Collyrida is
its pace**. The hand that keeps the organs from outrunning their budget, so
that when the whole is finally assembled there will be nothing in it that was
not already proven in the open. Five percent today; the bench announces the rest.

---

## 📄 Licence

The shared engine is distributed under **AGPL-3.0-only AND GPL-3.0-only
AND EUPL-1.2**: recipients comply with all three at once. See
[LICENSING.md](LICENSING.md) for the grant and its history (dual until
v1.0.0, triple from the partner's 2026-12-25 decision). These are
**copyleft** licences, chosen deliberately over permissive ones: what is
shared here cannot be enclosed later, by anyone, including us. If this project
ever goes quiet, the code, the measurements and the history remain yours to
carry forward.

---

## ⚖️ What this is NOT verified to do

Stated here so nobody has to discover them by disappointment:

- **No session-level saving is claimed. And none was found.** Five growing
  turns bill 1.016x governed over raw, within reasoning variance
  (`eval-session.json`, Dec 22; `TODO.md [3.4]`). The multiplier is ~1.0x:
  the pace costs wall time, not tokens.
- **The refuseless-lane baseline is unmeasured** (`TODO.md [0.2]`): the key
  for that lane was never in hand this session.
- **An aborted request keeps its slot**: measured 242 ms against an 82 ms
  solo baseline on the live engine, Dec 22. Not fixed; the cost is latency,
  one pace deep.
- **The December live runs are small samples** (2–3 repeats per arm). Every
  table states its n; treat the spreads as what they are.
- **The proof receipt is dated Dec 20.** Re-run `lake build` with the receipt
  scripts before quoting the base.
- **Model weights in the fiber is the horizon, not the shipment.** The 5%
  above paces; it does not relocate a single weight.

---

<div align="center">

### 🌊 Collyrida

*Talk to your model. She minds the provider.*

[![Support Our Journey](https://img.shields.io/badge/🔗_Support_Our_Journey-Ko--fi-FF5E5B?style=for-the-badge)](https://ko-fi.com/saimonokuma)

© 2026 Nova-Violet Role · Non-Profit Organization

*Created with ❤️ for the advancement of human understanding*

</div>
