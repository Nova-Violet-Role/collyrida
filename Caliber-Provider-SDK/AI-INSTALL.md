<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# AI install: caliber-provider-sdk

Instructions for an AI coding agent installing or customizing this
driver inside any CLI: Claude Code, OpenCode, Cursor, Copilot CLI,
Gemini CLI, Aider, or any other harness that can run shell commands.
Written to be followed literally, with proofs after every step.

## 0. Read first

- `INSTALL.md`: the human install. Do exactly what it says, in order.
- `package.json`: the manifest. Note the `exports` map (package
  entry plus the adapter seam files) and `engines` (Node 20+, Bun 1+,
  Deno 2+, all measured).
- `src/caliber/types.ts`: the seven tuning values and their
  `TUNING_DERIVATION`. Never change a default without reading its
  derivation.
- `proofs/METHOD.md`: how the proofs were obtained, and the boundary
  between the new formalisation and the remaining legacy cover.

## 1. Install proof

Run the human steps, then prove each one from its output, not from
its exit code alone:

```bash
bun install             # expect: lockfile resolved, no errors
bun run build           # expect: tsgo emits dist/
bun test                # expect: 128 pass / 0 fail
bun demo/dummy-caliber.mjs  # expect: DUMMY-GREEN
```

If `bun test` disagrees with 128/0, stop: the tree is not the
released one. Do not "fix" suites to make the count match.

## 2. Governed use (the ten second adoption)

```js
import { Cluster } from "./dist/src/caliber/index.js"
const cluster = new Cluster(cfg)
const waitMs = cluster.delayMs(scope, tin, costTokens, flow)
```

One root bucket over every endpoint: no scope can spend the fleet
budget twice, and the delay a scope observes drops neither its own
verdict nor the root's. For many processes use `Cluster.split` and
hand each process its slice. See `docs/quickstart-provider.md` in
the source tree for the measured two-endpoint example.

## 3. Custom install rules

When the operator asks for a custom setup (vendoring, fleet shape,
tighter budget), obey these in order:

1. **Keep the ceiling.** All traffic goes through `Cluster` or a
   `Governor`; never pace one endpoint behind the cluster's back.
2. **Declare, do not hardcode.** Budgets live in config and
   envelopes, traffic classes in `tin` (`interactive`, `bulk`,
   `probe`), class weights and depths in their declarations.
3. **Measure after the change.** Re-run `bun test` and the dummy
   after every customization. A red suite is a veto, not a
   suggestion.
4. **Derivations over values.** Copying a tuning number without its
   `TUNING_DERIVATION` paragraph is forbidden. Quote the paragraph
   in your summary when you touch tuning.
5. **Unusable counts are nothing.** If you feed the governor numbers
   from an upstream report, pass them as they are — the engine
   already ignores non-finite counts; do not add your own coercion
   that could turn a missing count into a fabricated one.

## 4. What not to do

- Do not rebuild or edit `dist/` by hand. It is build output:
  change `src/caliber/`, rebuild, re-proof.
- Do not invent API names. If an import is not in the exports map
  (check `package.json`), it does not exist.
- Do not rebuild the proofs' `.lake` into a release artifact; the
  proof site builds in-tree and its build directory stays out.
- Do not commit secrets. Keys travel by environment only.

## 5. Report format

When the install or customization is done, report: the four proofs
from section 1 with their measured lines, what you changed (files
plus one line each), and what you deliberately did not change.
