// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { DuplicateRegistrationError } from "../src/caliber/errors"
import type { Skill } from "../src/caliber/skill/types"
import {
  DEFAULT_KEYWORD_EXACT_SCORE,
  DEFAULT_KEYWORD_PARTIAL_SCORE,
  DEFAULT_PATTERN_SCORE,
  DefaultSkillDetector,
} from "../src/caliber/skill/detector"
import { DefaultSkillRegistry } from "../src/caliber/skill/registry"

const makeSkill = (
  name: string,
  triggers: Skill["triggers"],
  children?: Skill[],
): Skill => ({ name, description: `Skill ${name}`, triggers, children })

describe("DefaultSkillDetector", () => {
  const detector = new DefaultSkillDetector()

  test("returns null when no skills match", async () => {
    const skills = [makeSkill("revit", [{ type: "keyword", keyword: "wall" }])]
    const result = await detector.detect("hello world", skills)
    expect(result).toBeNull()
  })

  test("matches keyword trigger as exact word", async () => {
    const skills = [makeSkill("revit", [{ type: "keyword", keyword: "wall" }])]
    const result = await detector.detect("create a wall", skills)
    expect(result).not.toBeNull()
    expect(result!.skill.name).toBe("revit")
    expect(result!.confidence).toBe(DEFAULT_KEYWORD_EXACT_SCORE)
    expect(result!.method).toBe("keyword")
  })

  test("matches keyword trigger as substring with lower score", async () => {
    const skills = [makeSkill("revit", [{ type: "keyword", keyword: "wall" }])]
    const result = await detector.detect("drywall installation", skills)
    expect(result).not.toBeNull()
    expect(result!.confidence).toBe(DEFAULT_KEYWORD_PARTIAL_SCORE)
  })

  test("keyword matching is case-insensitive", async () => {
    const skills = [makeSkill("revit", [{ type: "keyword", keyword: "Wall" }])]
    const result = await detector.detect("create a WALL", skills)
    expect(result).not.toBeNull()
  })

  test("matches pattern trigger", async () => {
    const skills = [
      makeSkill("sheets", [{ type: "pattern", pattern: "create\\s+sheet" }]),
    ]
    const result = await detector.detect("please create sheet A101", skills)
    expect(result).not.toBeNull()
    expect(result!.skill.name).toBe("sheets")
    expect(result!.confidence).toBe(DEFAULT_PATTERN_SCORE)
    expect(result!.method).toBe("pattern")
  })

  test("pattern trigger uses custom flags", async () => {
    const skills = [
      makeSkill("test", [{ type: "pattern", pattern: "^EXACT$", flags: "" }]),
    ]
    expect(await detector.detect("EXACT", skills)).not.toBeNull()
    expect(await detector.detect("exact", skills)).toBeNull()
  })

  test("selects highest scoring skill", async () => {
    const skills = [
      makeSkill("low", [{ type: "keyword", keyword: "create" }]),
      makeSkill("high", [{ type: "pattern", pattern: "create\\s+wall" }]),
    ]
    const result = await detector.detect("create wall", skills)
    expect(result!.skill.name).toBe("high")
  })

  test("respects trigger weight", async () => {
    const skills = [
      makeSkill("weighted", [{ type: "keyword", keyword: "wall", weight: 0.5 }]),
      makeSkill("normal", [{ type: "keyword", keyword: "wall" }]),
    ]
    const result = await detector.detect("build a wall", skills)
    expect(result!.skill.name).toBe("normal")
  })

  test("detects child skills", async () => {
    const child = makeSkill("revit-sheets", [{ type: "keyword", keyword: "sheet" }])
    const parent = makeSkill(
      "revit",
      [{ type: "keyword", keyword: "revit" }],
      [child],
    )
    const result = await detector.detect("revit create sheet", [parent])
    expect(result).not.toBeNull()
    expect(result!.skill.name).toBe("revit")
    expect(result!.childSkill?.name).toBe("revit-sheets")
    expect(result!.confidence).toBeGreaterThan(DEFAULT_KEYWORD_EXACT_SCORE)
  })

  test("child confidence capped at 1", async () => {
    const child = makeSkill("child", [{ type: "pattern", pattern: "exact match" }])
    const parent = makeSkill(
      "parent",
      [{ type: "pattern", pattern: "exact match" }],
      [child],
    )
    const result = await detector.detect("exact match", [parent])
    expect(result!.confidence).toBeLessThanOrEqual(1)
  })

  test("semantic triggers never match", async () => {
    const skills = [
      makeSkill("semantic", [
        { type: "semantic", description: "anything about walls" },
      ]),
    ]
    const result = await detector.detect("wall", skills)
    expect(result).toBeNull()
  })

  test("method reflects primary trigger type", async () => {
    const patternSkill = makeSkill("p", [
      { type: "keyword", keyword: "test" },
      { type: "pattern", pattern: "test" },
    ])
    const result = await detector.detect("test", [patternSkill])
    expect(result!.method).toBe("pattern")
  })

  test("tie without context keeps the first", async () => {
    const skills = [
      makeSkill("first", [{ type: "keyword", keyword: "wall" }]),
      makeSkill("second", [{ type: "keyword", keyword: "wall" }]),
    ]
    const result = await detector.detect("build a wall", skills)
    expect(result!.skill.name).toBe("first")
  })

  test("tie with previousSkill prefers it", async () => {
    const skills = [
      makeSkill("first", [{ type: "keyword", keyword: "wall" }]),
      makeSkill("second", [{ type: "keyword", keyword: "wall" }]),
    ]
    const result = await detector.detect("build a wall", skills, {
      previousSkill: "second",
    })
    expect(result!.skill.name).toBe("second")
  })

  test("tie with absent previousSkill keeps the first", async () => {
    const skills = [
      makeSkill("first", [{ type: "keyword", keyword: "wall" }]),
      makeSkill("second", [{ type: "keyword", keyword: "wall" }]),
    ]
    const result = await detector.detect("build a wall", skills, {
      previousSkill: "other",
    })
    expect(result!.skill.name).toBe("first")
  })
})

describe("DefaultSkillRegistry", () => {
  test("registers and gets a skill", () => {
    const registry = new DefaultSkillRegistry()
    const skill = makeSkill("revit", [{ type: "keyword", keyword: "wall" }])
    registry.register(skill)
    expect(registry.get("revit")).toBe(skill)
  })

  test("duplicate registration throws named", () => {
    const registry = new DefaultSkillRegistry()
    registry.register(makeSkill("revit", []))
    expect(() => registry.register(makeSkill("revit", []))).toThrow(
      DuplicateRegistrationError,
    )
  })

  test("get misses unknown skills", () => {
    expect(new DefaultSkillRegistry().get("nope")).toBeUndefined()
  })

  test("getAll returns every skill in order", () => {
    const registry = new DefaultSkillRegistry()
    registry.register(makeSkill("a", []))
    registry.register(makeSkill("b", []))
    expect(registry.getAll().map((s) => s.name)).toEqual(["a", "b"])
  })

  test("descriptions summarize every trigger kind", () => {
    const registry = new DefaultSkillRegistry()
    registry.register(
      makeSkill("s", [
        { type: "keyword", keyword: "wall" },
        { type: "pattern", pattern: "create\\s+wall" },
        { type: "semantic", description: "walls" },
      ]),
    )
    expect(registry.getDescriptions()).toEqual([
      {
        name: "s",
        description: "Skill s",
        triggers: ["wall", "create\\s+wall", "walls"],
      },
    ])
  })
})

describe("keyword boundary corpus (RR-06)", () => {
  const det = new DefaultSkillDetector()
  const kw = (keyword: string) => [
    makeSkill("s", [{ type: "keyword", keyword }]),
  ]
  const score = async (keyword: string, input: string) =>
    (await det.detect(input, kw(keyword)))?.confidence ?? 0

  test("standalone ascii keyword is exact, embedded is partial", async () => {
    expect(await score("deploy", "deploy now")).toBe(0.8)
    expect(await score("deploy", "deployment")).toBe(0.5)
  })

  test("accented keyword standalone is exact", async () => {
    expect(await score("café", "café au lait")).toBe(0.8)
    expect(await score("café", "CAFÉ OUVERT")).toBe(0.8)
    expect(await score("naïve", "naïve approach")).toBe(0.8)
  })

  test("symbol-edged keywords are exact at word edges only", async () => {
    expect(await score("c++", "c++ programming")).toBe(0.8)
    expect(await score("c++", "use c++17")).toBe(0.5)
    expect(await score(".net", "the .net runtime")).toBe(0.8)
    expect(await score("node.js", "node.js is out")).toBe(0.8)
  })

  test("empty keyword never matches", async () => {
    expect(await det.detect("hello world", kw(""))).toBeNull()
  })

  test("hyphen and underscore neighbors follow word-char rules", async () => {
    expect(await score("read", "read-file")).toBe(0.8)
    expect(await score("file", "read_file")).toBe(0.5)
  })

  test("multi-word keyword exact at phrase edges", async () => {
    expect(await score("code review", "please code review this")).toBe(0.8)
    expect(await score("code review", "code reviews")).toBe(0.5)
  })

  test("accented neighbors count as word characters", async () => {
    expect(await score("caf", "café")).toBe(0.5)
    expect(await score("cole", "école")).toBe(0.5)
  })
})
