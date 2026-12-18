# Licensing

Copyright (c) Saimonokuma — Nova-Violet-Role org on GitHub.

## The grant

The shared Collyrida engine — every module both drivers carry — is
dual-licensed **AGPL-3.0-or-later OR EUPL-1.2**, at your option:

- `LICENSE-AGPL-3.0` — the GNU Affero General Public License, version 3.
- `LICENSE-EUPL-1.2` — the European Union Public Licence, version 1.2.

One source tree with two profiles cannot carry two exclusive licences
without contradiction, so it carries a dual grant and each release
artifact names the licence it ships under as its default:

| artifact | default licence | why |
|---|---|---|
| `caliber-user-sdk` | `LICENSE-AGPL-3.0` | It closes the network gap: a provider running the user's controller as a service must publish its changes. |
| `caliber-provider-sdk` | `LICENSE-EUPL-1.2` | The EU-compatible copyleft a provider can adopt without a procurement fight. |

## What is not covered by this grant

`@awesome-agent/agent-core` is an external runtime dependency of the
governed loop composition — it is not vendored into this tree, and it
keeps its own licence (`Apache-2.0`, see its `LICENSE` and `NOTICE`).
Nothing here re-licenses it.

## What this statement does not do

It does not replace the licence texts. In any conflict between this
page and `LICENSE-AGPL-3.0` or `LICENSE-EUPL-1.2`, the licence text
wins for the licence you chose.
