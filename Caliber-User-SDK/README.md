<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

<div align="center">

# Caliber User SDK

**The driver your agent holds. Paced fetch, envelopes, streamed settlement**

*One half of [Collyrida](../README.md) · Symbiogen-005 Immunitas*

[![Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/saimonokuma)
[![Nova-Violet Role](https://img.shields.io/badge/Nova--Violet-Role-9b59b6?style=for-the-badge)](https://github.com/Nova-Violet-Role)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only%20AND%20GPL--3.0--only%20AND%20EUPL--1.2-blue?style=for-the-badge)](../LICENSING.md)
[![JSR](https://jsr.io/badges/@nova-violet-role/caliber-user-sdk)](https://jsr.io/@nova-violet-role/caliber-user-sdk) [![JSR Score](https://jsr.io/badges/@nova-violet-role/caliber-user-sdk/score)](https://jsr.io/@nova-violet-role/caliber-user-sdk/score)

</div>

---

## What it is

The user-facing half of the Collyrida governor: the fetch your agent calls,
the envelope that carries the budget, the settlement that charges what the
provider billed. 604 against 604, re-measured Dec 22. Its companion, the
provider driver, accounts the same turn from the other side; both read one
engine.

- **Measured:** 810 passing over 42 suites; 13 figures rendered from live
  measurement JSON. See [`eval/README.md`](eval/README.md), the record this
  driver stands on.
- **Verify:** `bun test` for the suites; `bun eval/caliber-eval-verify.mjs`
  for the figures. Exit codes read directly.

## Use

```ts
import { Governor, DEFAULT_CALIBER_CONFIG } from "@nova-violet-role/caliber-user-sdk"

const governor = new Governor(DEFAULT_CALIBER_CONFIG, () => Date.now())
const scope = "https://api.example.com/v1"

const waitMs = governor.paceDelayMs(scope, "bulk", 400, "my-session")
// …wait waitMs, send, then settle against the provider's own bill:
governor.observe(scope, 850)
governor.settle(scope, "my-session", 604)
console.log(governor.stats(scope)?.chargedTokens) // 604: the bill, not the estimate
```

Or skip the wiring entirely with the adapter:
`createCaliberProvider` from
`@nova-violet-role/caliber-user-sdk/adapter/provider-openai`.

## 🥚 Dedica

This driver ships under **Symbiogen-005 Immunitas**: the fifth Symbiogen,
named for exemption from burden: she exempts the session from the Provider
Thingy. The full telling is in [`../DEDICA.md`](../DEDICA.md), the monument
in [`../media/dedica.svg`](../media/dedica.svg).

> *, Note of (Saimonokuma) the Creator: the ledger given a name and a file.
> What the user driver paces, the provider driver proves. And what the Bank
> stakes, the settlement matches to the token.*

## Licence

`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`, the same grant as the
whole tree. See [`../LICENSING.md`](../LICENSING.md).

Registry note: JSR metadata cannot express a conjunctive licence, so
the registry record names `AGPL-3.0-only`, the strictest of the
three. The actual grant is the triple in every file header and in
`LICENSING.md`; all three apply at once.

---

© 2026 Nova-Violet Role · Non-Profit Organization
