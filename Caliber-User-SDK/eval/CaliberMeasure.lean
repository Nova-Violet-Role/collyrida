-- SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
--
-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import CaliberGovernedAdapter
import CaliberAdapter

open CaliberGovernedAdapter CaliberAdapter

/- README contrast numbers, measured by the toolchain itself (v4.36.0 pin).
    The launcher runs this file with `lake env lean` and pairs each line
    with the corresponding runtime number. A line here with no runtime
    counterpart is a proved-but-unmeasured claim, and must read that way
    wherever it is printed. -/
#eval s!"turnCharge.unforgiven={turnCharge [400, 400] 604}"
#eval s!"turnCharge.forgiven={settleStep 400 400 604}"
#eval s!"forgive.vanishes={forgiveStep 400 400 400}"
#eval s!"queue.k10.d10000={queuedTotal 10 10000}"
#eval s!"concurrent.k10.d10000={concurrentTotal 10 10000}"
