// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T10-2 Lean plate renderer. C Control plates over exact theorem statements.
//
// Printed command (from collyrida/): bun docs/cover/plates/render-plates.mjs
// Output: docs/cover/plates/svg/plate-<id>.svg. No dependencies.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const dir = dirname(fileURLToPath(import.meta.url))
const defs = JSON.parse(readFileSync(join(dir, "plates.json"), "utf8"))
const outDir = join(dir, "svg")
mkdirSync(outDir, { recursive: true })

const BG = "#0d0b08"
const PANEL = "#16120c"
const GOLD = "#e8c33a"
const PARCHMENT = "#f2e9d8"
const MUTED = "#8a7f68"
const FONT = "font-family='Segoe UI, Noto Sans, sans-serif'"
const MONO = "font-family='Consolas, monospace'"

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const wrap = (s, n) => {
  const words = s.split(" ")
  const lines = []
  let line = ""
  for (const w of words) {
    if ((line + " " + w).trim().length > n && line) {
      lines.push(line.trim())
      line = w
    } else {
      line = line + " " + w
    }
  }
  if (line.trim()) lines.push(line.trim())
  return lines
}

let n = 0
for (const p of defs.plates) {
  const lines = wrap(p.statement, 52)
  const H = 240 + lines.length * 26
  const stmt = lines
    .map((ln, k) => `<text x="48" y="${150 + k * 26}" font-size="19" fill="${PARCHMENT}" ${MONO}>${esc(ln)}</text>`)
    .join("\n")
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="${H}" viewBox="0 0 760 ${H}">
<rect width="760" height="${H}" fill="${BG}" rx="10"/>
<rect x="8" y="8" width="744" height="${H - 16}" rx="7" fill="${PANEL}" stroke="${GOLD}" stroke-width="2.5"/>
<rect x="16" y="16" width="728" height="${H - 32}" rx="4" fill="none" stroke="${GOLD}" stroke-width="1" opacity="0.45"/>
<text x="48" y="58" font-size="13" letter-spacing="3" fill="${MUTED}" ${FONT}>${esc(p.file)}</text>
<text x="48" y="102" font-size="30" font-weight="bold" fill="${GOLD}" ${MONO}>${esc(p.name)}</text>
<line x1="48" y1="120" x2="712" y2="120" stroke="${GOLD}" stroke-width="1" opacity="0.4"/>
${stmt}
<text x="48" y="${H - 56}" font-size="15" font-style="italic" fill="${MUTED}" ${FONT}>${esc(p.gloss)}</text>
<text x="48" y="${H - 30}" font-size="11" letter-spacing="2" fill="${MUTED}" ${FONT}>PROVED IN LEAN 4 · NO SORRY · NO CUSTOM AXIOM</text>
</svg>
`
  writeFileSync(join(outDir, `plate-${p.id}.svg`), svg)
  n++
}
console.log(`PLATES-OK n=${n}`)
