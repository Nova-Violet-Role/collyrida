<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Licensing

Copyright (c) 2026 Saimono (Saimonokuma). Nova-Violet-Role org on GitHub.

## The grant

Changed 2026-12-25 by partner decision: was dual-licensed
**AGPL-3.0-or-later OR EUPL-1.2** with per-artifact defaults (that
grant covers v1.0.0 and dies with it). The shared Collyrida engine,
every module both drivers carry, is now distributed under the
conjunctive expression:

`AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`

Recipients must comply with all three licences simultaneously. The
full texts ship in `LICENSES/`:

- `LICENSES/AGPL-3.0-only.txt`. The GNU Affero General Public License, version 3.
- `LICENSES/GPL-3.0-only.txt`. The GNU General Public License, version 3.
- `LICENSES/EUPL-1.2.txt`. The European Union Public Licence, version 1.2.

Both release artifacts ship under this same expression. There are no
per-artifact defaults anymore: one tree, one grant, stated once.

## What is not covered by this grant

`@awesome-agent/agent-core` is an external runtime dependency of the
governed loop composition. It is not vendored into this tree, and it
keeps its own licence (`Apache-2.0`, see its `LICENSE` and `NOTICE`).
Nothing here re-licenses it.

## What this statement does not do

It does not replace the licence texts. In any conflict between this
page and a text in `LICENSES/`, the licence text wins.
