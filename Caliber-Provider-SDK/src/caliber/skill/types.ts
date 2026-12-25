// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Message } from "../llm/types.ts"

export interface Skill {
  readonly name: string
  readonly description: string
  readonly triggers: readonly SkillTrigger[]
  readonly children?: readonly Skill[]
  readonly toolFilter?: readonly string[]
}

export type SkillTrigger =
  | {
      readonly type: "keyword"
      readonly keyword: string
      readonly weight?: number
    }
  | {
      readonly type: "pattern"
      readonly pattern: string
      readonly flags?: string
      readonly weight?: number
    }
  | {
      readonly type: "semantic"
      readonly description: string
      readonly weight?: number
    }

export interface SkillMatch {
  readonly skill: Skill
  readonly childSkill?: Skill
  readonly confidence: number
  readonly method: "keyword" | "pattern" | "llm"
}

export interface SkillDetector {
  detect(
    input: string,
    skills: readonly Skill[],
    context?: DetectorContext
  ): Promise<SkillMatch | null>
}

export interface DetectorContext {
  readonly chatHistory?: readonly Message[]
  readonly activeTools?: readonly string[]
  readonly previousSkill?: string
}

export interface SkillLoader {
  loadPrompt(skillName: string): Promise<string>
}

export interface SkillRegistry {
  register(skill: Skill): void
  get(name: string): Skill | undefined
  getAll(): readonly Skill[]
  getDescriptions(): readonly SkillDescription[]
}

export interface SkillDescription {
  readonly name: string
  readonly description: string
  readonly triggers: readonly string[]
}
