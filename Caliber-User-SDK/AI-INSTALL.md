<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# AI install: caliber-user-sdk

Instructions for an AI coding agent installing or customizing this
driver inside any CLI: Claude Code, OpenCode, Cursor, Copilot CLI,
Gemini CLI, Aider, or any other harness that can run shell commands.
Written to be followed literally, with proofs after every step.

## 0. Read first

- `INSTALL.md`: the human install. Do exactly what it says, in order.
- `package.json`: the manifest. Note the `exports` map (package
  entry plus the adapter seam files) and `engines` (Node 20+, Bun
  1+, Deno 2+, all measured); from the zip, consumers import the
  build directory `dist-collyrida/` by relative path.
- `src/caliber/types.ts`: the seven tuning values and their
  `TUNING_DERIVATION`. Never change a default without reading its
  derivation.

## 1. Install proof

Run the human steps, then prove each one from its output, not from
its exit code alone:

```bash
bun install             # expect: lockfile resolved, no errors
bun run build:collyrida # expect: tsgo emits dist-collyrida/
bun test                # expect: 810 pass / 0 fail
bun demo/live-collyrida.mjs  # expect: DUMMY-TOY-OK faculties=8
```

If `bun test` disagrees with 810/0, stop: the tree is not the
released one. Do not "fix" suites to make the count match.

## 2. Governed use (the ten second adoption)

```js
import { createCaliberProvider } from "./dist-collyrida/adapter/provider-openai.js"
const provider = createCaliberProvider({ apiKey: process.env.KEY })
```

Every call through `provider` is paced, queued, measured, and
settled against the provider's own usage count. `charged == billed`,
per turn. See `demo/explore-3-retry.mjs` for the retry posture and
`demo/live-collyrida.mjs` for the full faculty tour.

## 3. Custom install rules

When the operator asks for a custom setup (vendoring, alternate
model, tighter budget), obey these in order:

1. **Keep the seam.** All traffic goes through the adapter seam
   (`dist-collyrida/adapter/`). Never import engine modules to
   bypass pacing: an unpaced import is a billing bug.
2. **Declare, do not hardcode.** Budgets live in envelopes, traffic
   classes in `tin` (`interactive`, `bulk`, `probe`). One word
   cascades the whole shaping chain.
3. **Measure after the change.** Re-run `bun test` and the toy
   dummy after every customization. A red suite is a veto, not a
   suggestion.
4. **Derivations over values.** Copying a tuning number without its
   `TUNING_DERIVATION` paragraph is forbidden. Quote the paragraph
   in your summary when you touch tuning.
5. **Profiles are data.** `profiles/caliber-user-sdk.profile.json`
   in the source tree declares the surface (44 names) and the 12
   presets. A new export must be declared there first.

## 4. What not to do

- Do not run the live turn without an explicit key from the
  operator. The toy proof is sufficient for install verification.
- Do not invent API names. If an import is not in
  `dist-collyrida/` (check with `ls`), it does not exist.
- Do not edit `dist-collyrida/` by hand. It is build output:
  change `src/caliber/`, rebuild, re-proof.
- Do not commit secrets. Keys travel by environment only.

## 5. Report format

When the install or customization is done, report: the four proofs
from section 1 with their measured lines, what you changed (files
plus one line each), and what you deliberately did not change.
