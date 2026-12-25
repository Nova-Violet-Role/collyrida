// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { engineGaps, describeBuild, FROZEN_BUILD, BUILD_UNDER_TEST } from "../eval/caliber-eval-build.mjs"

// The comparison harness must measure the engine under test, not the frozen
// build. The frozen build is the lane that must never move, so a comparison
// pointed at it can never observe a fix — it reports on an engine we do not
// ship. These tests hold that line without needing a provider.
//
// Every fixture here is written to a temp directory, so the test says nothing
// about this machine's builds and everything about the guard's logic.

const build = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "caliber-build-"))
  for (const [rel, body] of Object.entries(files)) {
    const full = join(dir, rel)
    mkdirSync(join(full, ".."), { recursive: true })
    writeFileSync(full, body)
  }
  return dir
}

const CURRENT = {
  "adapter/caliber-adapter.js": "function caliberFetch(fetch, service, queue, opts) { const chargeTokens = opts.chargeTokens }",
  "governor.js": "class Governor { constructor() { this.effective = nestEnvelope(cfg) } codel() { return new CoDel(t, this.cfg.codelSigmaMultiple) } }",
}

describe("a build is current only when it carries the engine's fixes", () => {
  test("a build with every marker has no gaps", () => {
    expect(engineGaps(build(CURRENT))).toEqual([])
  })

  test("a build missing the billing settlement is named as such", () => {
    const gaps = engineGaps(
      build({ ...CURRENT, "adapter/caliber-adapter.js": "function caliberFetch() {}" }),
    )
    expect(gaps.length).toBe(1)
    expect(gaps[0]).toContain("billing settlement")
  })

  test("a build missing the envelope and the derived target names both", () => {
    const gaps = engineGaps(build({ ...CURRENT, "governor.js": "class Governor {}" }))
    expect(gaps.length).toBe(2)
    expect(gaps.join(" ")).toContain("envelope")
    expect(gaps.join(" ")).toContain("derived CoDel target")
  })

  test("a build missing a whole file names the file, not a silent pass", () => {
    const gaps = engineGaps(build({ "governor.js": CURRENT["governor.js"]! }))
    expect(gaps.some((gap) => gap.includes("adapter/caliber-adapter.js"))).toBe(true)
  })

  test("the pre-fix build shape is refused: the old sample field is not the marker", () => {
    // The shape dist-caliber still carries: the 32-sample field, no settlement.
    const stale = build({
      "adapter/caliber-adapter.js": "function caliberFetch() {}",
      "governor.js": "new CoDel(this.cfg.targetLatencyMs, this.cfg.codelIntervalSamples)",
    })
    expect(describeBuild(stale).current).toBe(false)
    expect(describeBuild(stale).gaps.length).toBeGreaterThan(0)
  })
})

describe("the harness measures the engine under test by default", () => {
  test("the default build is the engine under test, never the frozen one", () => {
    expect(BUILD_UNDER_TEST).toBe("dist-collyrida")
    expect(FROZEN_BUILD).toBe("dist-caliber")
    expect(BUILD_UNDER_TEST).not.toBe(FROZEN_BUILD)
  })

  test("a description carries the build it measured and whether it is current", () => {
    const dir = build(CURRENT)
    const described = describeBuild(dir)
    expect(described.build).toBe(dir)
    expect(described.current).toBe(true)
    expect(described.gaps).toEqual([])
  })
})
