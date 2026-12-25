// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Default SkillDetector — keyword + pattern matching with confidence scoring
import type {
  Skill,
  SkillMatch,
  SkillDetector,
  SkillTrigger,
  DetectorContext,
} from "./types.js"

export interface DetectorConfig {
  readonly keywordExactScore?: number
  readonly keywordPartialScore?: number
  readonly patternScore?: number
  readonly childSkillWeight?: number
}

export const DEFAULT_KEYWORD_EXACT_SCORE = 0.8
export const DEFAULT_KEYWORD_PARTIAL_SCORE = 0.5
export const DEFAULT_PATTERN_SCORE = 0.9
export const DEFAULT_CHILD_SKILL_WEIGHT = 0.5

export class DefaultSkillDetector implements SkillDetector {
  private readonly keywordExactScore: number
  private readonly keywordPartialScore: number
  private readonly patternScore: number
  private readonly childSkillWeight: number

  constructor(config?: DetectorConfig) {
    this.keywordExactScore = config?.keywordExactScore ?? DEFAULT_KEYWORD_EXACT_SCORE
    this.keywordPartialScore = config?.keywordPartialScore ?? DEFAULT_KEYWORD_PARTIAL_SCORE
    this.patternScore = config?.patternScore ?? DEFAULT_PATTERN_SCORE
    this.childSkillWeight = config?.childSkillWeight ?? DEFAULT_CHILD_SKILL_WEIGHT
  }

  async detect(
    input: string,
    skills: readonly Skill[],
    context?: DetectorContext
  ): Promise<SkillMatch | null> {
    const lowerInput = input.toLowerCase()
    let bestMatch: SkillMatch | null = null

    for (const skill of skills) {
      const score = this.scoreSkill(skill, lowerInput, input)
      if (score <= 0) continue
      if (bestMatch && score < bestMatch.confidence) continue
      if (
        bestMatch &&
        score === bestMatch.confidence &&
        skill.name !== context?.previousSkill
      )
        continue

      const childMatch = skill.children?.length
        ? this.findBestChild(skill, lowerInput, input)
        : undefined

      bestMatch = {
        skill,
        childSkill: childMatch?.skill,
        confidence: childMatch
          ? Math.min(1, score + childMatch.confidence * this.childSkillWeight)
          : score,
        method: this.getPrimaryMethod(skill.triggers),
      }
    }

    return bestMatch
  }

  private scoreSkill(
    skill: Skill,
    lowerInput: string,
    rawInput: string
  ): number {
    let maxScore = 0

    for (const trigger of skill.triggers) {
      const score = this.scoreTrigger(trigger, lowerInput, rawInput)
      if (score > maxScore) {
        maxScore = score
      }
    }

    return maxScore
  }

  private scoreTrigger(
    trigger: SkillTrigger,
    lowerInput: string,
    rawInput: string
  ): number {
    const weight = trigger.weight ?? 1

    switch (trigger.type) {
      case "keyword": {
        const keyword = trigger.keyword.toLowerCase()
        if (!keyword || !lowerInput.includes(keyword)) return 0

        const exactWord = this.hasExactOccurrence(lowerInput, keyword)
        return (exactWord ? this.keywordExactScore : this.keywordPartialScore) * weight
      }

      case "pattern": {
        const regex = new RegExp(trigger.pattern, trigger.flags ?? "i")
        return regex.test(rawInput) ? this.patternScore * weight : 0
      }

      case "semantic":
        return 0
    }
  }

  private hasExactOccurrence(lowerInput: string, keyword: string): boolean {
    const wordChar = /[\p{L}\p{N}_]/u
    let from = 0
    for (;;) {
      const idx = lowerInput.indexOf(keyword, from)
      if (idx === -1) return false
      const before = idx === 0 ? "" : lowerInput[idx - 1]
      const afterIdx = idx + keyword.length
      const after = afterIdx >= lowerInput.length ? "" : lowerInput[afterIdx]
      if ((!before || !wordChar.test(before)) && (!after || !wordChar.test(after))) {
        return true
      }
      from = idx + 1
    }
  }

  private findBestChild(
    parent: Skill,
    lowerInput: string,
    rawInput: string
  ): { skill: Skill; confidence: number } | undefined {
    if (!parent.children?.length) return undefined

    let best: { skill: Skill; confidence: number } | undefined

    for (const child of parent.children) {
      const score = this.scoreSkill(child, lowerInput, rawInput)
      if (score > 0 && (!best || score > best.confidence)) {
        best = { skill: child, confidence: score }
      }
    }

    return best
  }

  private getPrimaryMethod(
    triggers: readonly SkillTrigger[]
  ): SkillMatch["method"] {
    for (const t of triggers) {
      if (t.type === "pattern") return "pattern"
    }
    return "keyword"
  }
}
