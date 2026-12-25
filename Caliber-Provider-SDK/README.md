<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

<div align="center">

# Caliber Provider SDK

**The SDK the bill answers to. Cluster roots, demotion guard, window law, scrape**

*One half of [Collyrida](../README.md) · Symbiogen-005 Immunitas*

[![Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/saimonokuma)
[![Nova-Violet Role](https://img.shields.io/badge/Nova--Violet-Role-9b59b6?style=for-the-badge)](https://github.com/Nova-Violet-Role)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only%20AND%20GPL--3.0--only%20AND%20EUPL--1.2-blue?style=for-the-badge)](../LICENSING.md)
[![JSR](https://jsr.io/badges/@nova-violet-role/caliber-provider-sdk)](https://jsr.io/@nova-violet-role/caliber-provider-sdk) [![JSR Score](https://jsr.io/badges/@nova-violet-role/caliber-provider-sdk/score)](https://jsr.io/@nova-violet-role/caliber-provider-sdk/score)

</div>

---

## What it is

The provider-facing half of the Collyrida governor: the Cluster root that
splits budgets across endpoints, the EndpointPool that demotes the failing
and holds the last healthy, the YeahLaw window, the Prometheus scrape that
omits rather than zero-fills. Its companion, the user driver, paces the same
turn from the other side; both read one engine.

- **Measured:** 128 passing over 14 suites; 7 figures rendered from the real
  modules. See [`eval/README.md`](eval/README.md), the record this driver
  stands on.
- **Verify:** `bun test` for the suites; `bun eval/caliber-prov-verify.mjs`
  for the figures. Exit codes read directly.

## Use

```ts
import { Cluster, DEFAULT_CALIBER_CONFIG } from "@nova-violet-role/caliber-provider-sdk"

const cluster = new Cluster(DEFAULT_CALIBER_CONFIG, () => Date.now())

// Per arriving send, on whichever endpoint it lands: the delay drops
// neither the scope's own verdict nor the shared root's.
const waitMs = cluster.delayMs("https://eu.example.com/v1", "bulk", 8_000, "tenant-a")
```

Across processes, `Cluster.split(60_000, [100, 50, 12])` hands each
process a slice that cannot sum past the whole.

## Licence

`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`, the same grant as the
whole tree. See [`../LICENSING.md`](../LICENSING.md).

Registry note: JSR metadata cannot express a conjunctive licence, so
the registry record names `AGPL-3.0-only`, the strictest of the
three. The actual grant is the triple in every file header and in
`LICENSING.md`; all three apply at once.

---

© 2026 Nova-Violet Role · Non-Profit Organization
