// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { ContextBuilder, SystemPromptConfig } from "./types.js"

const DEFAULT_SKILL_PRIORITY = 100

export class DefaultContextBuilder implements ContextBuilder {
  build(config: SystemPromptConfig): string {
    const sections: string[] = []

    if (config.basePrompt) {
      sections.push(config.basePrompt)
    }

    if (config.agentPrompt) {
      sections.push(config.agentPrompt)
    }

    if (config.skillPrompts?.length) {
      const sorted = [...config.skillPrompts].sort(
        (a, b) =>
          (a.priority ?? DEFAULT_SKILL_PRIORITY) -
          (b.priority ?? DEFAULT_SKILL_PRIORITY),
      )

      for (const sp of sorted) {
        sections.push(
          `<skill name="${sp.skillName}">\n${sp.content}\n</skill>`,
        )
      }
    }

    if (config.memorySections?.length) {
      const sorted = [...config.memorySections].sort(
        (a, b) => b.relevance - a.relevance,
      )

      for (const ms of sorted) {
        sections.push(`<memory key="${ms.key}">\n${ms.content}\n</memory>`)
      }
    }

    if (config.dynamicSections?.length) {
      for (const ds of config.dynamicSections) {
        sections.push(`<${ds.label}>\n${ds.content}\n</${ds.label}>`)
      }
    }

    return sections.join("\n\n")
  }
}
