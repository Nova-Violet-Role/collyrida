<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Quickstart: the user driver in five minutes

One governed turn, start to finish. You need Bun 1.x (or Node 20+ for
the built output) and the driver installed — from the zip
(`Caliber-User-SDK/INSTALL.md`) or from JSR:

```sh
bunx jsr add @nova-violet-role/caliber-user-sdk
```

## Step 1: a governed turn

Save this as `turn.mjs` beside the SDK (adjust the import path to
where the build output lives: `./dist-collyrida/index.js` from inside
`Caliber-User-SDK/`, or the package name if you installed from JSR):

```js
import { Governor, DEFAULT_CALIBER_CONFIG } from "./dist-collyrida/index.js";

const governor = new Governor(DEFAULT_CALIBER_CONFIG, () => Date.now());
const scope = "https://api.example.com/v1";

// 1. Pace: charge the request estimate (400 tokens) before the send.
const waitMs = governor.paceDelayMs(scope, "bulk", 400, "my-session");
console.log(`wait before send: ${waitMs} ms`);

// 2. …your send happens here, after waiting waitMs…

// 3. Observe and settle: the provider billed 604, so the turn is
//    charged the rest of the bill (204 more), ending at the bill.
governor.observe(scope, 850);
governor.settle(scope, "my-session", 604);

const stats = governor.stats(scope);
console.log(`charged=${stats.chargedTokens} cwnd=${stats.cwnd} mode=${stats.mode}`);
```

Run it (`bun turn.mjs` or `node turn.mjs`). Measured output
(2026-12-25, both runtimes):

```text
wait before send: 0 ms
charged=604 cwnd=1 mode=slow-start
```

The turn was estimated at 400, billed 604, and charged 604 — the
bill, not the estimate. That identity (charged =
`max(estimate, billed)` per turn) is proved in
`proofs/Settlement.lean` (`turn_charge`).

## Step 2: use the adapter instead of hand-wiring

Step 1 shows the mechanism. In real code you do not wire it by hand:
the adapter seam does pace → send → observe → settle for you.

```js
import { createCaliberProvider } from "./dist-collyrida/adapter/provider-openai.js"

const provider = createCaliberProvider({ apiKey: process.env.KEY })
```

Every call through `provider` is paced, queued per flow, measured,
and settled against the provider's own usage count. For an
OpenAI-compatible endpoint use
`adapter/provider-openai-compatible.js` (`createCaliberCompatibleProvider`).

## Step 3: declare your own envelope

The provider sets the window; you distribute inside it. An envelope
only ever tightens:

```js
const governor = new Governor(DEFAULT_CALIBER_CONFIG, () => Date.now(), {
  budgetTokensPerMin: 30_000,  // my own ceiling inside the fence
  patienceMs: 2_000,           // never wait longer than this
  deferWhenCapped: true,      // …and if I would, do not send at all
})
```

A budget above the fence buys nothing — that is proved
(`EnvelopeNest.nest_of_user_exceeds`), not conventional.

## Where next

- `demo/live-collyrida.mjs` — the eight faculties against a stub
  (expect `DUMMY-TOY-OK faculties=8`), then two live turns with a key.
- `docs/README-Noob.md` — every faculty in plain language.
- `docs/api-user.md` — the full exported surface.
- `docs/the-two-drivers.md` — how the two drivers relate.
