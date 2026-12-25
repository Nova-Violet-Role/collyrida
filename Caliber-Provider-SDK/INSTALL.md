<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Install: caliber-provider-sdk

The provider driver of Collyrida, installed from this zip. Three
commands, then a proof that the fleet ceiling holds.

## You need

- **Bun** 1.x (`bun --version` should answer). Bun runs the tests,
  the demos, and the builds. The built output also runs on Node 20+
  and Deno 2 (measured; see the engines field).
- Network access for one step only: fetching dependencies. Everything
  after that runs offline.
- For the proofs only: elan (the Lean toolchain is pinned in
  `proofs/lean-toolchain`). The driver itself never needs Lean.

## Steps

```bash
unzip caliber-provider-sdk.zip -d caliber-provider-sdk
cd caliber-provider-sdk/Caliber-Provider-SDK

bun install
bun run build
bun test
```

What each step does:

1. `bun install` fetches `effect` and `@awesome-agent/agent-core`
   (pinned in `bun.lock`), plus the optional AI SDK peer packages.
2. `bun run build` compiles `src/caliber/` to `dist/` with the
   TypeScript native preview compiler. The package entry is
   `dist/src/caliber/index.js`; the exports map in `package.json`
   names it and the adapter seam files.
3. `bun test` runs the 14 suites. Expect `128 pass / 0 fail`.

Or from JSR, without the zip:

```sh
bunx jsr add @nova-violet-role/caliber-provider-sdk
```

## Prove it

```bash
bun demo/dummy-caliber.mjs
```

Expect `DUMMY-GREEN`: against a simulated provider, a naive client
overloads every turn; the governed one stays under the rooftop,
recovers from losses, and holds a 5 000-turn soak inside the window
bounds. Nothing leaves your machine.

To prove the proofs (optional, needs elan):

```bash
cd proofs && lake exe cache get && LAKE_JOBS=1 lake build
```

## Use it

Import through the package entries — the build output by relative
path from the zip, or the package name from JSR:

```js
import { Cluster } from "./dist/src/caliber/index.js"

const cluster = new Cluster(cfg)
// per arriving send, on whichever endpoint it lands:
const waitMs = cluster.delayMs(scope, tin, costTokens, flow)
```

Start from `docs/quickstart-provider.md` in the source tree (two
endpoints, one budget, measured output) and
`demo/bench-head-to-head.mjs` for the naive-vs-governed comparison.
The full exported surface is `docs/api-provider.md`.

## Licence

`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`, per file headers and
the companion `LICENSING.md`. Full texts in `LICENSES/`.
