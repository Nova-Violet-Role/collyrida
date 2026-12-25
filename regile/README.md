<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->
<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->

# regile

[![JSR](https://jsr.io/badges/@nova-violet-role/regile)](https://jsr.io/@nova-violet-role/regile) [![JSR Score](https://jsr.io/badges/@nova-violet-role/regile/score)](https://jsr.io/@nova-violet-role/regile/score)

Governable triple-license help for any tree, on request. Regile walks a repo through the conjunctive `AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2` cover (JSR registry metadata names the strictest component, AGPL-3.0-only, because the registry cannot express a conjunctive grant; the triple in the file headers is the actual licence): distribution cover, license texts, REUSE.toml, headers, full coverage sweep, SBOM, badge run, and CI gate. It answers `/regile` and licensing questions, and stays quiet the rest of the time.

## Use

- Run `/regile` in a repo to start the governed licensing run.
- Or ask anything about licenses, REUSE, SPDX, or copyright headers; the prompt gate serves the procedure.
- Badge registration always waits for the user's name, email, and explicit go-ahead.

## Layout

| Path | Contents |
|---|---|
| `skills/regile/SKILL.md` | the governed procedure; edit here |
| `hooks/regile-core.js` | on-demand serve, intent gate, cover check |
| `hooks/regile-activate.js` | one quiet offer on uncovered trees |
| `hooks/regile-prompt.js` | serves the skill on licensing questions only |
| `hooks/regile-subagent.js` | silent by design |
| `.opencode/plugins/regile.mjs` | command registration only |
| `.opencode/command/regile.md` | the `/regile` command |
| `scripts/build-cover.js` | renders the triple cover for an owner |
| `scripts/probe-compliance.js` | checks a directory for the cover |
| `tests/` | governance, procedure, and engine checks |

## Working on it

```bash
node --test tests/*.test.js
```

## Global install

Copy this directory to `<config>/opencode/plugins/regile/` and add `"./plugins/regile"` to the `plugin` array in `opencode.jsonc`. Restart OpenCode. Run `/regile` in any repo.

## Claude install (adapted 2026-12-24, T10-2)

This tree also ships the Claude marketplace shape (same base as the
OpenCode variant, Claude descriptors added): `.claude-plugin/`
(marketplace + plugin manifests), `hooks/hooks.json` (session opener,
prompt gate, silent subagent), and `commands/regile.md` (the `/regile`
command). Install:

```bash
cp -r regile ~/.claude/plugins/marketplaces/regile
```

then register `regile` in `known_marketplaces.json` and
`installed_plugins.json` beside the `agile` entries, and restart
Claude Code. The hooks are the same scripts OpenCode uses; the prompt
gate already reads the Claude stdin payload. Tests: `node --test
tests/*.test.js` (22 pass / 2 fail, identical at the partner's
source; the two seed-comment precedence failures are pre-existing).

## License

`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`, see [LICENSE](LICENSE) and `LICENSES/`.
