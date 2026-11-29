import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// The presets a user picks from: four cost tiers.
//
// The user's controller holds all 41 exports; a preset is the short list of
// decisions that turn that machinery into a bill. Four tiers, from the most
// restrained to the engine's own default. A lower tier declares a smaller budget
// and accepts a longer wait, so the burn rate falls — that is the whole trade.
//
// Every preset is validated against the real types rather than typed from
// memory: every envelope key must exist on `CaliberEnvelope` and every config
// key on `CaliberConfig`, read from the built declarations in the linked tree,
// because that build is what runs.

const REPO = join(import.meta.dir, "..", "..")
const PROFILE = join(REPO, "profiles", "caliber-user-sdk.profile.json")
const LINKED = process.env.CALIBER_LINKED_BUILD ?? "D:/OPENCODE-SRC/opencode-dev/packages/llm/dist-collyrida"

interface Preset {
  readonly name: string
  readonly tier: number
  readonly what: string
  readonly tin: string
  readonly config?: Record<string, unknown>
  readonly envelope?: Record<string, unknown>
  readonly flow?: string
}

const profile = (): { presets?: Preset[] } => JSON.parse(readFileSync(PROFILE, "utf8"))

const fieldsOf = (file: string, iface: string): string[] => {
  const text = readFileSync(join(LINKED, file), "utf8")
  const start = text.indexOf(`interface ${iface}`)
  if (start === -1) throw new Error(`${iface} not found in ${file}`)
  const body = text.slice(start)
  const end = body.indexOf("\n}")
  return [...body.slice(0, end).matchAll(/^\s+readonly (\w+)\??:/gm)].map((m) => m[1]!)
}

const CALIBER_CONFIG = fieldsOf("types.d.ts", "CaliberConfig")
const CALIBER_ENVELOPE = fieldsOf("types.d.ts", "CaliberEnvelope")

const COST_TIERS = ["major-low-cost", "low-cost", "mid-cost", "normal-cost"]

describe("the user profile offers four cost tiers", () => {
  test("exactly four presets exist", () => {
    expect((profile().presets ?? []).length).toBe(4)
  })

  test("the four tiers are the cost ladder, in order", () => {
    const presets = [...(profile().presets ?? [])].sort((a, b) => a.tier - b.tier)
    expect(presets.map((p) => p.name)).toEqual(COST_TIERS)
  })

  test("tiers are 1..4 and unique", () => {
    const tiers = (profile().presets ?? []).map((p) => p.tier)
    expect([...tiers].sort()).toEqual([1, 2, 3, 4])
  })

  test("every preset names what the user is trading away", () => {
    for (const preset of profile().presets ?? []) {
      expect(preset.what.length).toBeGreaterThan(40)
      expect(["interactive", "bulk", "probe"]).toContain(preset.tin)
    }
  })
})

describe("a lower tier declares a smaller budget, which is what makes it cheaper", () => {
  const byTier = () => new Map((profile().presets ?? []).map((p) => [p.name, p]))
  const budgetOf = (name: string): number | undefined => {
    const p = byTier().get(name)
    return p?.envelope?.budgetTokensPerMin as number | undefined
  }

  test("major-low-cost holds the smallest budget", () => {
    const major = budgetOf("major-low-cost")
    expect(major).toBeDefined()
    expect(major!).toBeLessThan(budgetOf("low-cost")!)
    expect(major!).toBeLessThan(budgetOf("mid-cost")!)
  })

  test("the budgets rise with the tier", () => {
    expect(budgetOf("low-cost")!).toBeLessThan(budgetOf("mid-cost")!)
  })

  test("normal-cost declares nothing, so it is the engine's own default", () => {
    // The baseline arm item 3.3 compares against. An envelope here would make
    // the control a second shaped arm and the comparison meaningless.
    const normal = byTier().get("normal-cost")!
    expect(normal.envelope).toBeUndefined()
  })
})

describe("the paced tiers actually accept a wait, or shaping is inert", () => {
  const byName = () => new Map((profile().presets ?? []).map((p) => [p.name, p]))

  test("the three cheaper tiers turn the interactive exemption off", () => {
    // By CaliberActuator.interactive_never_paces an exempt interactive send is
    // never delayed, so a cost tier that left the exemption on would pace
    // nothing at all and cost exactly what the baseline costs.
    for (const name of ["major-low-cost", "low-cost", "mid-cost"]) {
      expect(byName().get(name)!.config?.interactiveNeverPaced).toBe(false)
    }
  })

  test("normal-cost keeps the exemption, because it is the default experience", () => {
    expect(byName().get("normal-cost")!.config?.interactiveNeverPaced).toBe(true)
  })

  test("the cheaper tiers defer rather than send late", () => {
    expect(byName().get("major-low-cost")!.envelope?.deferWhenCapped).toBe(true)
    expect(byName().get("low-cost")!.envelope?.deferWhenCapped).toBe(true)
  })
})

describe("every key a preset names is a real field", () => {
  test("config keys exist on CaliberConfig", () => {
    const real = new Set(CALIBER_CONFIG)
    const wrong: string[] = []
    for (const preset of profile().presets ?? []) {
      for (const key of Object.keys(preset.config ?? {})) if (!real.has(key)) wrong.push(`${preset.name}.${key}`)
    }
    expect(wrong).toEqual([])
  })

  test("envelope keys exist on CaliberEnvelope", () => {
    const real = new Set(CALIBER_ENVELOPE)
    const wrong: string[] = []
    for (const preset of profile().presets ?? []) {
      for (const key of Object.keys(preset.envelope ?? {})) if (!real.has(key)) wrong.push(`${preset.name}.${key}`)
    }
    expect(wrong).toEqual([])
  })
})

describe("the check can fail", () => {
  test("an invented config key is caught", () => {
    expect(new Set(CALIBER_CONFIG).has("aFieldThatDoesNotExist")).toBe(false)
  })

  test("an invented envelope key is caught", () => {
    expect(new Set(CALIBER_ENVELOPE).has("patienceSeconds")).toBe(false)
  })

  test("the linked build is the authority, and it exists", () => {
    expect(existsSync(join(LINKED, "types.d.ts"))).toBe(true)
  })
})
