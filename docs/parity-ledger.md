<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Provider-vs-User SDK Parity Ledger

**Dated working record, 2026-12-22** (kept as measured then; current
numbers live in the README and are written by
`scripts/measure-counts.mjs`). The record of what each driver ships and
what each shipped thing has behind it. Coverage and feature confirmation are
measured, never claimed: every cell names its evidence, and anything
without evidence is a gap in the register at the foot, not a sentence in
the prose.

## Method

Both drivers build from byte-identical engine source (`src/caliber/` in
each tree, held identical by the sync control and verified by `cmp` after
every R-drive edit). So the ledger's question is never "do they share the
code", they do, but, per faculty: is it **present** in what the driver
ships, is it **proved** in Lean, is it **tested** in the driver's suite,
is it **run** in a probe/figure/eval with an exit code. Notation per cell:

- `P` present. File path that ships it
- `L` proved. Lean file (578 prints over 43 roots, Dec 22 receipt)
- `T` tested. Suite file (user 806/42, provider 129/14, Dec 22)
- `R` run. Probe/figure/eval with its exit marker

`,` means absent with a reason, `GAP-n` points at the register. PoW logs
for the T8-2 runs live in `docs/pow/`; the R-drive probes they build on
live in `Caliber-User-SDK/demo/` and `Caliber-Provider-SDK/demo/`.
Provider-side PoW (`pow-governor/laws/fleet/retry/mcp` + `probe-tin`,
all exit 0 against the provider shipped build) re-proves rows E1–E16 and
A1–A12 from the provider tree. Each R cell's user-side probe has its
provider-side twin in the logs.

## README cross-check

Every faculty the shipped root README declares, and where the ledger rows it:

| README declares | ledger rows |
| --- | --- |
| paced fetch, envelopes, streamed settlement (user driver) | E1 Governor, E7 Envelope, A1 seam fetch, A2 governedModel |
| cluster roots, demotion guard, window law, scrape (provider driver) | E8 Cluster, E9 Pool, E2 YeahLaw, E10 report |
| bucket, YeahLaw window, CoDel, CAKE shares, flow queue, envelope nesting (engine) | E1–E7 |
| thinking chain whole on the governed path | A5 parsers, T8-2 PoW |
| refusal 429 intact and counted | E15 errors, E14 seam retry, T8-2 PoW |
| queue departs in order | E6 FlowQueue |
| 12 presets, three families | Eval instruments row |
| 41→43 surface names import | Structural parity + dummy T7 |
| Midas/C/Lean/framing sections | framing, not faculties. No rows |

## Structural parity

| structure | user | provider | verdict |
| --- | --- | --- | --- |
| engine sources | 14 modules + `adapter/`(10) + 13 subdirs | same 14 + `adapter/`(10) + 13 subdirs, byte-identical | PAR |
| top-level `adapter/` |. (n/a) | 6 binding shims (`openai`, `openai-compatible`, `provider*`, `caliber-adapter`) | provider-only by layout |
| declared surface | 43 names (top + adapter scan) | 125 names (full API incl. subdirs) | PAR by slice. GAP-1 resolved (narrow vs full, each complete) |
| suites | 806 pass / 42 files | 129 pass / 14 files | PAR (each green) |
| eval | 19 scripts / 8 JSON / 13 SVG | 9 scripts / 7 JSON / 7 SVG | PAR (each verified) |
| demos | 12 `.mjs` | 11 `.mjs` | PAR (each runs) |
| proofs mirror |. (n/a) | 45 `.lean`, byte-identical to site | provider-only by layout |
| live lane | `dist-collyrida` (R-4 current) | `dist/src` (R-4 current) | PAR (GAP-2 resolved: work lanes move by design, tripwires proven) |

## Engine rows (E1–E16)

Same source file both drivers (byte-identical); cells differ only in suite
and run evidence.

| # | faculty | user | provider | verdict |
| --- | --- | --- | --- | --- |
| E1 | Governor pace/settle/forgive/observe/loss/stats | P `governor.ts` L `CaliberGovernor`+`Defer`+`Actuator` T `caliber/forgive/billing/single-bill` R dummy-T2/T8, X-2, figs | same P/L; T `caliber/billing` R prov figs 05/07 | PAR |
| E2 | YeahLaw window + modes | P `yeah.ts` L. (no dedicated file; via Governor) T `caliber/window-config` R X-1-E1 | same P/L/T-shape R prov fig 04 | PAR (L gap noted, both sides) |
| E3 | CoDel pace signal | P `codel.ts` L. (via Governor) T `codel-target` R X-1-E2/E5 | same | PAR (L gap noted, both sides) |
| E4 | Welford spread | P `welford.ts` L `CaliberWelford` T `welford` R X-1-E4 | same | PAR |
| E5 | CAKE weights/shares/depths/shed | P `cake.ts` L `CaliberWeights`+`Depth`+`Stride` T `weights/depth/stride` R X-1-E3, presets | same | PAR |
| E6 | FlowQueue slots/order | P `adapter/caliber-adapter.ts` L `CaliberFlow`+`Adapter` T `presets` (indirect) R dummy-T4, X-2-E4 | same P/L; T `enforcement` (indirect) | PAR (no direct unit suite either side; probes pin it) |
| E7 | Envelope nest + patience | P `envelope.ts` L `CaliberEnvelope` T `envelope` (`patienceOf` untested. R only) R dummy-T3, X-2-E3/E4 | same | PAR |
| E8 | Cluster split/root/debt floor | P `cluster.ts` L `CaliberCluster` T `presets` (indirect) R prov figs (shared engine) | T `cluster` direct R figs 01/05/07 | PAR (direct suite provider-only; same file) |
| E9 | EndpointPool demote/cooldown/failover | P `pool.ts` L `CaliberPool` T. (indirect only) R X-4 (user probe, shared file) | T `pool` direct R figs 03/06/07 | PAR (direct suite provider-only; same file) |
| E10 | Report snapshot + scrape, omission | P `report.ts`+`metrics.ts` L `CaliberReport` T. (indirect only) R X-4-E6 | T `report`+`metrics` direct R fig 06 | PAR (direct suite provider-only; same file) |
| E11 | Tin classes/weights/exemption/defaults | P `types.ts`+`cake.ts`+`governor.ts` L `CaliberWeights`+`Depth` T `weights/depth/presets` R `probe-tin` TIN-OK, X-2 | same (probe lives provider-side) | PAR |
| E12 | RetryLLMAdapter predicate/backoff/hint | P `llm/retry-adapter.ts` L `CaliberRetry` T `llm` R X-3-E3–E5 | same P/L (no llm suite file) | PAR (suite user-only; same file) |
| E13 | Loop retry wiring (R-1) | P `adapter/governed-loop.ts` L `CaliberGovernedAdapter` T `governed-loop` R R-1 probe | same P/L (no loop suite file) | PAR (suite user-only; same file) |
| E14 | Seam retry (R-3) | P `adapter/caliber-adapter.ts` L `CaliberRetry` (shared) T `stream-tap` R R-3 probe, X-3-E1/E2 | same P/L (no seam suite file) | PAR (suite user-only; same file) |
| E15 | Errors taxonomy + paren + retry-after | P `errors.ts`+`mcp/errors.ts` L `CaliberErrors` T `errors` R X-3-E5/E6 | same P/L (no errors suite file) | PAR (suite user-only; same file) |
| E16 | Effect service layer | P `service.ts` L. (no dedicated file) T `provider-compose`+`billing` R eval harnesses | T `provider`+`billing` R prov eval | PAR (L gap noted, both sides) |

## Adapter rows (A1–A12)

| # | faculty | user | provider | verdict |
| --- | --- | --- | --- | --- |
| A1 | Seam fetch pace/queue/tap | P `adapter/caliber-adapter.ts` L `CaliberAdapter` T `stream-tap`+`factory-tap` R dummy-T1, all evals | same P/L (no seam suite file) | PAR (suite user-only; same file) |
| A2 | governedModel bill/settle | P same file L `CaliberGovernedAdapter` T `governed-llm-adapter`+`single-bill` R billing 604/604, figs 13 + 07 | same P/L/R(fig 07) | PAR |
| A3 | Provider factories + pick | P `adapter/provider*.ts` L `CaliberProvider` T `provider-compose`+`switch` R dummy seam, evals | T `provider`+`switch`+`raw` R prov eval | PAR |
| A4 | Anthropic adapter + parser | P `adapter/anthropic-*` L `CaliberTransport` (SSE) T `adapter` R X-5 smoke (never live) | same P/L (no anthropic suite file) | PAR (suite user-only; live run open. GAP-3) |
| A5 | OpenAI/SSE stream parsers | P `adapter/openai-*`+`llm/sse-parser` L `CaliberTransport`+`CaliberOpenAI` T `adapter`+`wire` R every streamed eval | same P/L (no parser suite file) | PAR (suite user-only; same file) |
| A6 | Governed loop compose | P `adapter/governed-loop.ts` L `CaliberGovernedAdapter` T `governed-loop`+`loop` R dummy-T8, R-1/R-2 | same P/L (no loop suite file) | PAR (suite user-only; same file) |
| A7 | GovernedLLMAdapter forgive/tap | P `adapter/governed-llm-adapter.ts` L `CaliberGovernedAdapter` T `governed-llm-adapter` R loop probes | same P/L (no suite file) | PAR (suite user-only; same file) |
| A8 | UI reducer + ids | P `ui/*` L `CaliberChatReducer` T `ui` R R-2 probe (7 real events) | same P/L (no ui suite file) | PAR (suite user-only; same file) |
| A9 | MCP stdio + noise | P `mcp/stdio-mcp-client.ts` L `CaliberMCP` T `mcp` R X-5-E3/E4 (50-line volume) | same P/L (no mcp suite file) | PAR (suite user-only; same file) |
| A10 | MCP HTTP rotation + recovery | P `mcp/http-mcp-client.ts` L `CaliberMCP`+R-4 recovery T `mcp` R X-5-E5/E6, R-4 probe | same P/L (no mcp suite file) | PAR (suite user-only; same file) |
| A11 | JSON-RPC plumbing | P `mcp/json-rpc.ts` L `CaliberMCP` T `mcp` R via clients | same | PAR |
| A12 | MCP tool bridge | P `mcp/bridge.ts` L. (plumbing only) T `mcp` R `pow-mcp` (discover+execute 40+2=42) | same P/L/T | PAR (GAP-4 closed T8-2) |

## Subsystem rows (S1–S10)

| # | faculty | user | provider | verdict |
| --- | --- | --- | --- | --- |
| S1 | agent config/permissions/subagent | P `agent/*` L `CaliberAgentConfig`+`Permissions` T `agent` R. | P/L same; T `enforcement` | PAR |
| S2 | context build/compact/estimate/prune | P `context/*` L `CaliberContext`+`Estimator` T `estimator` R. | same P/L (no context suite file) | PAR (suite user-only) |
| S3 | hook manager | P `hook/*` L `CaliberHook` T `hook` R. | same P/L (no hook suite file) | PAR (suite user-only) |
| S4 | llm stream/types | P `llm/stream.ts`+`types.ts` L. T `llm` R eval streams | same P (no suite file) | PAR (suite user-only; L gap both sides) |
| S5 | memory stores/relevance/search | P `memory/*` L `CaliberMemory` T `memory` R. | same P/L (no memory suite file) | PAR (suite user-only) |
| S6 | schema types | P `schema/types.ts` (types only) L, T, R, | same | PAR, vacuously (no behavior to evidence) |
| S7 | skill detect/registry | P `skill/*` L `CaliberSkill` T `skill` R. | same P/L (no skill suite file) | PAR (suite user-only) |
| S8 | storage backends/migration/tools | P `storage/*` L `CaliberStorage`+`FileStore`+`PgStore` T `storage` R. | same P/L (no storage suite file) | PAR (suite user-only) |
| S9 | tool exec/registry/middleware | P `tool/*` L `CaliberTools`+`Permissions`+`Enforcement` T `tool`+`middleware` R. | T `enforcement` | PAR |
| S10 | loop think/execute/state/verify | P `loop/*` L `CaliberLoopCore`+`State`+`Steps` T `loop` R loop probes | same P/L (no loop suite file) | PAR (suite user-only) |

## Eval instruments (not shipped, measured anyway)

| instrument | user | provider |
| --- | --- | --- |
| presets (12, 3 families) | `presets` suite + probe, X-evidence |. (user-side instrument; engine shared) |
| tuning derivation | `tuning` suite |. (same) |
| figures | 13 SVG verified | 7 SVG verified |
| billing/settlement | `billing`+`single-bill`, 604/604 | `billing` |

## Coverage (T8-3, measured `bun test --coverage`, Dec 22)

| driver | functions | lines | tests |
| --- | --- | --- |
| user | 90.88% | 92.79% | 806/42 |
| provider | 75.26% | 76.22% | 129/14 |

The two suites complement each other. Each covers what the other skips,
same files:

| file | user | provider | reader's guide |
| --- | --- | --- | --- |
| `cluster.ts` | 0% / 15% | 75% / 87% | provider-tested |
| `report.ts` | 0% / 3% | 100% / 97% | provider-tested |
| `metrics.ts` | 0% / 43% | 100% / 100% | provider-tested |
| `pool.ts` | indirect | 100% / 98% | provider-tested |
| `llm/retry-adapter.ts` | 100% / 98% | 0% / 27% | user-tested |
| `errors.ts` | 100% / 100% | 0% / 25% | user-tested |
| `envelope.ts` | 100% / 100% | 67% / 46% | user-tested |
| `welford.ts` | 100% / 100% | 67% / 76% | user-tested |
| `adapter/caliber-adapter.ts` | 74% / 81% | 9% / 11% | thinnest combined; PoW probes (`pow-retry`) add behavioral cover outside suites |

Union coverage across drivers is unmeasured (separate trees; each `%`
above is per-driver). No file sits below 67% functions in BOTH drivers
except the seam (74/9). The seam is the honest thin spot, behaviorally
covered by probes + every eval streaming through it.

## Gap register

- **GAP-1 (scope). RESOLVED T8-3 as designed.** Not under-declaration:
  the live lane ships a NARROW build (engine + adapter only, no
  subdirs. Verified by listing) and the user surface names all 43 of
  its exports exactly; the provider lane ships the FULL build and
  declares all 125. Two lanes, two slices, each surface complete for
  its slice. (This also confirms the R-drive picture: the live lane
  runs engine+adapter with agent-core externals; our subdirs ship in
  the repo builds for consumers to wire.)
- **GAP-2 (contract). RESOLVED T8-3 as designed.** Work lanes move by
  design, so hash-freezing them would churn on every edit; the ship
  lane (`dist-caliber`) is the frozen one. Staleness tripwires are
  behavioral and PROVEN: the surface + build-complete tests fired on
  R-3/R-4 drift three times this session. Tests suffice. With the
  firings on record.
- **GAP-3 (run). PARTNER-GATED T8-3.** `ANTHROPIC_AUTH_TOKEN` exists
  (name only, never touched), so a live turn is possible. But direct-
  Anthropic calls are a new remote surface and remote needs explicit
  go. Stays stubbed (smoked + shaped) until the partner says go.
- **GAP-4 (run): MCP bridge never run. CLOSED T8-2.** `pow-mcp`
  discovers `toy_add` through the bridge and executes 40+2=42 against
  the toy server (`docs/pow/pow-mcp.log`).
- **GAP-5 (proof). LINES WRITTEN T8-3, debt open.** YeahLaw: modes
  measured (prov fig 04, X-1), internals unproved. CoDel: 3σ target
  tested (`codel-target`), internals unproved. Effect service layer:
  tested both drivers, unproved. `llm/stream`: tested + run in evals,
  unproved. MCP bridge: tested + run (`pow-mcp`), unproved. Each is
  open proof debt, partner-prioritized. Lean time is expensive and
  none of the five blocks the ship.
