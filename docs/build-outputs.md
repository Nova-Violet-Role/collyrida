<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# Build outputs: which directory is what, and what ships

Measured 2026-12-25. There are three build-output directories in this
tree and they are not interchangeable. This page is the verdict for
each, with the evidence beside it.

| directory | verdict | evidence |
|:--|:--|:--|
| `Caliber-User-SDK/dist-collyrida/` | **The evolving user build. Ships.** Built by `bun run build:collyrida` (`tsconfig.collyrida.json`); it is the package entry for npm-style and JSR consumers and what the demos and the surface test import. | `package.json` `exports`/`files`; `jsr.json` publish set; rebuilt and re-probed under Node, Bun and Deno for 1.0.2. |
| `Caliber-User-SDK/dist-caliber/` | **Frozen. Never rebuilt.** The frozen main provider's build, kept byte-for-byte; `test/caliber-freeze.test.ts` hashes every file against its recorded value and fails on any drift. It caught an accidental rebuild during the 1.0.2 cycle, which is what it is for. It does not ship in the npm/JSR package (`files` excludes it). | `test/caliber-freeze.test.ts` (green after restoration, 2026-12-25); `package.json` `files`. |
| `Caliber-Provider-SDK/dist/` | **The evolving provider build. Ships.** Built by `bun run build` (`tsconfig.build.json`, `rootDir: .`, hence the `dist/src/caliber/` prefix); it is the provider package entry. | `package.json` `exports`/`files`; `jsr.json` publish set; same three-engine probe as the user build. |

Two consequences worth stating plainly:

- If you change `src/caliber/` in either SDK, rebuild the evolving
  output and commit it in the same change. A stale dist is a printed
  lie of exactly the kind `scripts/measure-counts.mjs` exists to
  refuse for numbers.
- If a change seems to require rebuilding `dist-caliber/`, stop: that
  directory is a recorded artifact, and changing it is a release
  decision, not a build step.
