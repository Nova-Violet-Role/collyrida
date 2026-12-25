<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Quickstart: the provider driver in five minutes

One ceiling over many endpoints. You need Bun 1.x (or Node 20+ for
the built output) and the driver installed — from the zip
(`Caliber-Provider-SDK/INSTALL.md`) or from JSR:

```sh
bunx jsr add @nova-violet-role/caliber-provider-sdk
```

## Step 1: two endpoints, one budget

Save this as `fleet.mjs` beside the SDK (adjust the import path:
`./dist/src/caliber/index.js` from inside `Caliber-Provider-SDK/`,
or the package name if you installed from JSR):

```js
import { Cluster, DEFAULT_CALIBER_CONFIG } from "./dist/src/caliber/index.js";

const cfg = { ...DEFAULT_CALIBER_CONFIG, sustainableTokensPerMin: 60_000, burstAllowanceTokens: 10_000 };
// A fixed clock, so the numbers below are exact; pass Date.now in production.
const cluster = new Cluster(cfg, () => 0);

// Endpoint A spends most of the fleet burst in one send…
const a = cluster.delayMs("https://eu.example.com/v1", "bulk", 8_000, "tenant-a");
// …so endpoint B, whose own scope is untouched, still waits: the root
// bucket is shared, and its verdict is never dropped.
const b = cluster.delayMs("https://us.example.com/v1", "bulk", 8_000, "tenant-b");

console.log(`endpoint A delay: ${a} ms; endpoint B delay: ${b} ms`);
console.log(`root state: burst=${cluster.state().burst} scopes=${cluster.state().scopes.join(",")}`);
```

Measured output (2026-12-25, Bun and Node):

```text
endpoint A delay: 0 ms; endpoint B delay: 6000 ms
root state: burst=10000 scopes=https://eu.example.com/v1,https://us.example.com/v1
```

Without the root bucket each endpoint would believe it owns the
whole 60 000 budget and the fleet would spend it twice. The combined
delay drops neither scope's verdict nor the root's below the cap —
proved in `proofs/QueueStride.lean` (`clusterDelay_ge_root`,
`clusterDelay_le`).

## Step 2: many processes, no coordination

The root lives in one process. Across processes, split statically —
each process gets its weight's slice and the slices cannot sum past
the whole:

```js
import { Cluster } from "./dist/src/caliber/index.js";

const slices = Cluster.split(60_000, [100, 50, 12]);
// slices sum to at most 60_000, for any weights you declare
// (QueueStride.split_sum_le_global; negative or non-finite
// weights count as zero).
```

Give each process its slice as its `sustainableTokensPerMin`.

## Step 3: see the fleet behave

```sh
bun demo/dummy-caliber.mjs
```

Expect `DUMMY-GREEN`: a naive client overloads 400/400 turns against
the simulated provider; the governed one overloads about 10/400 and
recovers, then holds a 5 000-turn soak inside the window bounds.

## Where next

- `docs/api-provider.md` — the full exported surface.
- `Caliber-Provider-SDK/proofs/METHOD.md` — how the proofs were
  obtained and how to re-run the receipt yourself.
- `docs/the-two-drivers.md` — how the two drivers relate.
