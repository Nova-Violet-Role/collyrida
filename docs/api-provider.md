<!-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com> -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->

# API reference: @nova-violet-role/caliber-provider-sdk

Generated 2026-12-25 from the declared entry points at commit `0fe6459`
by importing each entry of the tracked build and reading its
declaration file. Regenerate with `bun artifacts/gen-api.mjs`
from the source tree; if this page and the build disagree, the
build is right and the page is stale.

Distinct runtime names across all entries: **44**.


## `@nova-violet-role/caliber-provider-sdk`

Entry file: `dist/src/caliber/index.js`

### Runtime exports

- `Caliber` (object)
- `Cluster` (class)
- `CoDel` (class)
- `DEFAULT_CALIBER_CONFIG` (object)
- `EndpointPool` (class)
- `Governor` (class)
- `Service` (class)
- `StrideScheduler` (class)
- `TIN_MAX_DEPTH` (object)
- `TIN_WEIGHT` (object)
- `TUNING_DERIVATION` (object)
- `Welford` (class)
- `YEAH` (object)
- `YeahLaw` (class)
- `defaultLayer` (object)
- `depthOf` (function)
- `fairShare` (function)
- `layer` (object)
- `layerWith` (function)
- `nestEnvelope` (function)
- `patienceOf` (function)
- `renderPrometheus` (function)
- `resolveCaliberConfig` (function)
- `servedFlows` (function)
- `shareOf` (function)
- `snapshot` (function)
- `weightOf` (function)

## `@nova-violet-role/caliber-provider-sdk/adapter`

Entry file: `dist/src/caliber/adapter/caliber-adapter.js`

### Runtime exports

- `FLOW_HEADER` (string)
- `FlowQueue` (class)
- `MODEL_SCOPE` (string)
- `RETRYABLE_STATUS` (object)
- `TIN_HEADER` (string)
- `caliberFetch` (function)
- `governedModel` (function)
- `governedModelFor` (function)
- `observeStream` (function)
- `withCaliber` (function)

### Types

- `CaliberOptions`
- `GovernableModel`
- `StreamSample`

## `@nova-violet-role/caliber-provider-sdk/adapter/provider`

Entry file: `dist/src/caliber/adapter/provider.js`

### Runtime exports

- `FLOW_HEADER` (string)
- `FlowQueue` (class)
- `MODEL_SCOPE` (string)
- `RETRYABLE_STATUS` (object)
- `TIN_HEADER` (string)
- `caliberFetch` (function)
- `caliberService` (function)
- `createCaliber` (function)
- `governedModel` (function)
- `governedModelFor` (function)
- `resetCaliberService` (function)

### Types

- `CaliberProviderOptions`
- `GovernableProvider`
- `UpstreamFactory`

## `@nova-violet-role/caliber-provider-sdk/adapter/provider-openai`

Entry file: `dist/src/caliber/adapter/provider-openai.js`

### Runtime exports

- `createCaliberProvider` (function)

## `@nova-violet-role/caliber-provider-sdk/adapter/provider-openai-compatible`

Entry file: `dist/src/caliber/adapter/provider-openai-compatible.js`

### Runtime exports

- `createCaliberCompatibleProvider` (function)

## `@nova-violet-role/caliber-provider-sdk/adapter/governed-loop`

Entry file: `dist/src/caliber/adapter/governed-loop.js`

### Runtime exports

- `createGovernedLoop` (function)

### Types

- `GovernedLoopOptions`

## `@nova-violet-role/caliber-provider-sdk/adapter/governed-llm-adapter`

Entry file: `dist/src/caliber/adapter/governed-llm-adapter.js`

### Runtime exports

- `GovernedLLMAdapter` (class)

### Types

- `GovernedCaliber`
- `GovernedInner`
- `GovernedLLMOptions`
- `GovernedStream`
- `GovernedUsage`
