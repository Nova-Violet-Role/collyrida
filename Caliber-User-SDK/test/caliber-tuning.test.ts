// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Governor } from "../src/caliber/governor"
import { CoDel } from "../src/caliber/codel"
import { DEFAULT_CALIBER_CONFIG, TUNING_DERIVATION } from "../src/caliber/types"
import type { CaliberConfig } from "../src/caliber/types"

// The tuning block: every configurable value carries a derivation, and the
// governor wires each value the way its derivation says. A value with no
// derivation is a guess wearing a config file, so the completeness test refuses
// a block where any field lacks one or where a derivation cites no source.
//
// The wiring test is the one that caught the port-back miss: the field that
// sized the old 32-sample CoDel array was still being passed as CoDel's
// `sigmaMultiple`, so production ran 32 sigmas while the CoDel test proved 3.

const THREE_SIGMAS = 3

// A stream with moderate spread and one late high sample, so a 3-sigma target
// paces the late sample while a 32-sigma target does not.
const NOISY = [100, 180, 95, 210, 88, 195, 105, 230, 92, 175, 110, 205, 600]

const feed = (codel: CoDel, samples: number[]): CoDel => {
  for (const s of samples) codel.observe(s)
  return codel
}

describe("the governor's CoDel uses the configured sigma multiple", () => {
  test("a governor and a three-sigma CoDel pace a bulk send identically", () => {
    const governor = new Governor(DEFAULT_CALIBER_CONFIG)
    const codel = feed(new CoDel(DEFAULT_CALIBER_CONFIG.targetLatencyMs, THREE_SIGMAS), NOISY)
    for (const rtt of NOISY) governor.observe("scope", rtt)
    const lastRtt = NOISY[NOISY.length - 1]!
    expect(governor.pace("scope", "bulk", 0, "flow").cappedMs).toBe(codel.paceDelayMs(lastRtt))
  })
})

describe("the tuning block derives every value", () => {
  const fields = Object.keys(DEFAULT_CALIBER_CONFIG) as (keyof CaliberConfig)[]

  test("every configurable field names a derivation", () => {
    for (const field of fields) {
      const entry = TUNING_DERIVATION[field]
      expect(entry).toBeDefined()
      expect(entry.note.length).toBeGreaterThan(20)
      expect(["measured", "proved", "unmeasured"]).toContain(entry.source)
    }
  })

  test("the block names no field the config does not have", () => {
    expect(Object.keys(TUNING_DERIVATION).sort()).toEqual([...fields].sort())
  })

  test("an unmeasured value stays at its conservative default", () => {
    for (const field of fields) {
      if (TUNING_DERIVATION[field].source === "unmeasured") {
        expect(DEFAULT_CALIBER_CONFIG[field]).toBe(false)
      }
    }
  })

  test("the sigma multiple is the three the CoDel test proves", () => {
    expect(DEFAULT_CALIBER_CONFIG.codelSigmaMultiple).toBe(THREE_SIGMAS)
  })

  test("the obsolete 32-sample field is gone", () => {
    expect("codelIntervalSamples" in DEFAULT_CALIBER_CONFIG).toBe(false)
  })
})
