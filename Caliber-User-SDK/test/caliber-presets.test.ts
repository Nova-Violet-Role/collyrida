// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// Twelve presets: four for each of the three families a user steers.
//
// The controller holds all 41 exports, but they are not 41 knobs. They divide
// into three families and four layers of plumbing:
//
//   control (speed)      CoDel, Welford, FlowQueue, observeStream
//   money (flow)         fairShare, shareOf, weightOf, depthOf, servedFlows, StrideScheduler
//   congestion (shape)   YeahLaw, YEAH
//
//   plumbing, which a preset never names: Governor (the composition), Cluster /
//   EndpointPool / snapshot / renderPrometheus (fleet), Service / layer* (service),
//   createCaliber / withCaliber / governedModel* / caliberFetch (seam), the four
//   wire constants, and the data block.
//
// So a preset selects from three families only, and each family gets four
// settings from the most restrained to the most permissive. Every key is checked
// against the real types read from this driver's own tracked build
// (dist-collyrida), because that build is what ships. CALIBER_LINKED_BUILD
// can point the same check at a build linked into another tree.

const REPO = join(import.meta.dir, "..", "..")
const PROFILE = join(REPO, "profiles", "caliber-user-sdk.profile.json")
const LINKED = process.env.CALIBER_LINKED_BUILD ?? join(import.meta.dir, "..", "dist-collyrida")

type Family = "control" | "money" | "congestion"

interface Preset {
  readonly name: string
  readonly family: Family
  readonly rank: number
  readonly what: string
  readonly tin: string
  readonly config?: Record<string, unknown>
  readonly envelope?: Record<string, unknown>
  readonly flow?: string
}

const profile = (): { presets?: Preset[] } => JSON.parse(readFileSync(PROFILE, "utf8"))
const presets = (): Preset[] => profile().presets ?? []
const inFamily = (f: Family): Preset[] => presets().filter((p) => p.family === f).sort((a, b) => a.rank - b.rank)

const fieldsOf = (file: string, iface: string): string[] => {
  const text = readFileSync(join(LINKED, file), "utf8")
  const start = text.indexOf(`interface ${iface}`)
  if (start === -1) throw new Error(`${iface} not found in ${file}`)
  const body = text.slice(start)
  return [...body.slice(0, body.indexOf("\n}")).matchAll(/^\s+readonly (\w+)\??:/gm)].map((m) => m[1]!)
}

const CONFIG_FIELDS = fieldsOf("types.d.ts", "CaliberConfig")
const ENVELOPE_FIELDS = fieldsOf("types.d.ts", "CaliberEnvelope")

const EXPECTED: Record<Family, string[]> = {
  control: ["speed-immediate", "speed-brisk", "speed-steady", "speed-patient"],
  money: ["cost-major-low", "cost-low", "cost-mid", "cost-normal"],
  congestion: ["shape-tight", "shape-narrow", "shape-balanced", "shape-full"],
}

describe("twelve presets, four per family", () => {
  test("exactly twelve exist", () => {
    expect(presets().length).toBe(12)
  })

  for (const family of ["control", "money", "congestion"] as Family[]) {
    test(`${family}: exactly four, named in order`, () => {
      expect(inFamily(family).map((p) => p.name)).toEqual(EXPECTED[family])
    })

    test(`${family}: ranks are 1..4`, () => {
      expect(inFamily(family).map((p) => p.rank)).toEqual([1, 2, 3, 4])
    })
  }

  test("preset names are unique across families", () => {
    const names = presets().map((p) => p.name)
    expect(new Set(names).size).toBe(names.length)
  })

  test("every preset says what the user trades away", () => {
    for (const p of presets()) expect(p.what.length).toBeGreaterThan(40)
  })
})

describe("the control family turns the speed ladder", () => {
  test("the lowest rank never waits, by the engine's own exemption", () => {
    expect(inFamily("control")[0]!.config?.interactiveNeverPaced).toBe(true)
  })

  test("patience rises with the rank, up to the hard cap", () => {
    const patience = inFamily("control")
      .slice(1)
      .map((p) => p.envelope?.patienceMs as number)
    expect(patience.length).toBe(3)
    expect(patience[0]!).toBeLessThan(patience[1]!)
    expect(patience[1]!).toBeLessThan(patience[2]!)
    // MAX_PACE_MS is 10 000; patience can only shorten a wait, never extend it.
    expect(patience[2]!).toBeLessThanOrEqual(10000)
  })

  test("the two shortest waits drop a capped send, the longer ones delay it", () => {
    const [immediate, brisk, steady, patient] = inFamily("control")
    expect(immediate!.envelope?.deferWhenCapped).toBeUndefined()
    expect(brisk!.envelope?.deferWhenCapped).toBe(true)
    expect(steady!.envelope?.deferWhenCapped).toBe(false)
    expect(patient!.envelope?.deferWhenCapped).toBe(false)
  })
})

describe("the money family turns the cost ladder", () => {
  const budget = (i: number) => inFamily("money")[i]!.envelope?.budgetTokensPerMin as number | undefined

  test("the budgets rise with the rank", () => {
    expect(budget(0)!).toBeLessThan(budget(1)!)
    expect(budget(1)!).toBeLessThan(budget(2)!)
  })

  test("the top tier declares nothing, so it is the engine's own default", () => {
    expect(inFamily("money")[3]!.envelope).toBeUndefined()
  })

  test("the three cheaper tiers turn the interactive exemption off", () => {
    for (const p of inFamily("money").slice(0, 3)) {
      expect(p.config?.interactiveNeverPaced).toBe(false)
    }
  })
})

describe("the congestion family turns the window ladder", () => {
  test("maxWindow rises with the rank, ending at the reference ceiling", () => {
    const windows = inFamily("congestion").map((p) => p.config?.maxWindow as number)
    expect(windows.length).toBe(4)
    expect(windows[0]!).toBeLessThan(windows[1]!)
    expect(windows[1]!).toBeLessThan(windows[2]!)
    expect(windows[2]!).toBeLessThan(windows[3]!)
    expect(windows[3]!).toBe(16)
  })

  test("no preset asks for a window above the reference ceiling", () => {
    for (const p of inFamily("congestion")) {
      expect(p.config?.maxWindow as number).toBeLessThanOrEqual(16)
    }
  })
})

describe("every key a preset names is a real field", () => {
  test("config keys exist on CaliberConfig", () => {
    const real = new Set(CONFIG_FIELDS)
    const wrong: string[] = []
    for (const p of presets()) {
      for (const key of Object.keys(p.config ?? {})) if (!real.has(key)) wrong.push(`${p.name}.${key}`)
    }
    expect(wrong).toEqual([])
  })

  test("envelope keys exist on CaliberEnvelope", () => {
    const real = new Set(ENVELOPE_FIELDS)
    const wrong: string[] = []
    for (const p of presets()) {
      for (const key of Object.keys(p.envelope ?? {})) if (!real.has(key)) wrong.push(`${p.name}.${key}`)
    }
    expect(wrong).toEqual([])
  })

  test("maxWindow is a real CaliberConfig field, because the congestion family turns it", () => {
    expect(CONFIG_FIELDS).toContain("maxWindow")
  })
})

describe("the check can fail", () => {
  test("an invented config key is caught", () => {
    expect(new Set(CONFIG_FIELDS).has("aFieldThatDoesNotExist")).toBe(false)
  })

  test("an invented envelope key is caught", () => {
    expect(new Set(ENVELOPE_FIELDS).has("patienceSeconds")).toBe(false)
  })

  test("the build that is the authority exists", () => {
    expect(existsSync(join(LINKED, "types.d.ts"))).toBe(true)
  })
})
