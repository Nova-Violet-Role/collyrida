// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types"
import { Governor } from "../src/caliber/governor"

// The congestion family's lever.
//
// Three families share the engine, and each needs a knob a preset can turn:
// control (speed) has the CoDel target and the patience, money (flow) has the
// budget and the weights, and congestion (shape) has the window ceiling —
// `YeahLaw`'s only parameter, which the Governor never passed.
//
// A smaller ceiling means the law cannot open as far, so the rate it offers is
// never larger. That is what makes a congestion preset mean anything: the same
// work, a narrower window, fewer tokens arriving at once.

describe("the window ceiling is configurable", () => {
  test("CaliberConfig carries maxWindow", () => {
    expect("maxWindow" in DEFAULT_CALIBER_CONFIG).toBe(true)
  })

  test("the default ceiling is the reference's 16", () => {
    expect(DEFAULT_CALIBER_CONFIG.maxWindow).toBe(16)
  })

  test("the governor passes the configured ceiling to the law", () => {
    const narrow = new Governor({ ...DEFAULT_CALIBER_CONFIG, maxWindow: 4 })
    // A fresh law starts at the minimum window, so the ceiling shows only once
    // it has opened. Drive it open with clean samples.
    for (let i = 0; i < 40; i++) narrow.observe("scope", 100)
    const wide = new Governor({ ...DEFAULT_CALIBER_CONFIG, maxWindow: 16 })
    for (let i = 0; i < 40; i++) wide.observe("scope", 100)
    expect(narrow.stats("scope")!.cwnd).toBeLessThanOrEqual(4)
    expect(wide.stats("scope")!.cwnd).toBeLessThanOrEqual(16)
    expect(narrow.stats("scope")!.cwnd).toBeLessThan(wide.stats("scope")!.cwnd)
  })

  test("a narrower window never offers a larger rate", () => {
    const narrow = new Governor({ ...DEFAULT_CALIBER_CONFIG, maxWindow: 4 })
    const wide = new Governor({ ...DEFAULT_CALIBER_CONFIG, maxWindow: 16 })
    for (let i = 0; i < 40; i++) {
      narrow.observe("scope", 100)
      wide.observe("scope", 100)
    }
    expect(narrow.stats("scope")!.flowRatePerMin).toBeLessThanOrEqual(wide.stats("scope")!.flowRatePerMin)
  })
})
