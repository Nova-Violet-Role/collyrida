// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Permission rule matching — separated from config builder (SRP)
import type { PermissionRule } from "./types.js"

/** Match a tool+action against permission rules. First matching rule wins. Default: "ask". */
export function matchPermission(
  rules: readonly PermissionRule[],
  toolName: string,
  action: string
): "allow" | "deny" | "ask" {
  for (const rule of rules) {
    if (globMatch(rule.tool, toolName) && globMatch(rule.action, action)) {
      return rule.decision
    }
  }
  return "ask"
}

/** Simple glob match — supports * (any run) and ? (single char).
    Wildcards never match line terminators, mirroring regex `.`;
    literals match themselves. Two-pointer scan with a saved star
    position keeps pathological patterns linear (RR-07). */
export function globMatch(pattern: string, value: string): boolean {
  const isTerminator = (ch: string): boolean =>
    ch === "\n" || ch === "\r" || ch === "\u2028" || ch === "\u2029"

  let p = 0
  let v = 0
  let star = -1
  let mark = -1

  while (v < value.length) {
    const pc = pattern[p]
    if (pc === "?" && !isTerminator(value[v])) {
      p++
      v++
      continue
    }
    if (pc === "*") {
      star = p
      mark = v
      p++
      continue
    }
    if (pc !== undefined && pc === value[v]) {
      p++
      v++
      continue
    }
    if (star !== -1 && mark < value.length && !isTerminator(value[mark])) {
      p = star + 1
      mark++
      v = mark
      continue
    }
    return false
  }

  while (pattern[p] === "*") p++
  return p === pattern.length
}
