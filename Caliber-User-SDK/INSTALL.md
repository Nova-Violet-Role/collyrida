<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Install: caliber-user-sdk

The user driver of Collyrida, installed from this zip. Three commands,
then a proof that you are governed.

## You need

- **Bun** 1.x (`bun --version` should answer) to install, build and
  test from the zip: the test runner and the lockfile are Bun's. The
  built output itself runs on Node 20+ and Deno 2 as well (measured).
- Network access for one step only: fetching dependencies. Everything
  after that runs offline, except the optional live turn.

## Steps

```bash
unzip caliber-user-sdk.zip -d caliber-user-sdk
cd caliber-user-sdk/Caliber-User-SDK

bun install
bun run build:collyrida
bun test
```

What each step does:

1. `bun install` fetches `effect` and `@awesome-agent/agent-core`
   (pinned in `bun.lock`), plus the optional AI SDK peer packages.
2. `bun run build:collyrida` compiles `src/caliber/` to
   `dist-collyrida/` with the TypeScript native preview compiler.
   The build is the governed surface: 44 names across the declared entries.
3. `bun test` runs the 42 suites. Expect `810 pass / 0 fail`.

## Prove it

```bash
bun demo/live-collyrida.mjs
```

Expect `DUMMY-TOY-OK faculties=8`. Nothing leaves your machine: the
provider in this run is a stub. With a live key on the cpagui lane,
the same script appends two real turns and prints
`DUMMY-LIVE-OK turns=2`.

## Use it

Import through the declared entries — from the zip, the build
output by relative path; from JSR, the package name
(`@nova-violet-role/caliber-user-sdk` and `./adapter` subpaths):

```js
import { Governor } from "./dist-collyrida/governor.js"
import { createCaliberProvider } from "./dist-collyrida/adapter/provider-openai.js"

const provider = createCaliberProvider({ apiKey: process.env.KEY })
```

Start from `demo/live-collyrida.mjs` (toy tour of all eight
faculties) and `demo/explore-3-retry.mjs` (the retry posture: what
is retried, what fails fast). The Noob tour for every faculty is
`docs/README-Noob.md` in the source tree.

## Licence

`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`, per file headers and
the companion `LICENSING.md`. Full texts in `LICENSES/`.
