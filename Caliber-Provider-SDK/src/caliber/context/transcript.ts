// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Message } from "../llm/types.ts"

export function buildTranscript(messages: readonly Message[]): string {
  return messages
    .map((m) => {
      if (m.role === "assistant") {
        const text = m.content
          .filter(
            (p): p is Extract<typeof p, { type: "text" }> => p.type === "text",
          )
          .map((p) => p.text)
          .join("")
        return `Assistant: ${text}`
      }
      return `${m.role}: ${m.content}`
    })
    .join("\n")
}
