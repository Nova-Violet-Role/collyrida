// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T10-1 cover renderer. Medals first (faculty x38, victory, milestone),
// then the Caliber rendered as cover in the C Control theme.
//
// Printed command (from collyrida/): bun docs/cover/render.mjs
// Output: docs/cover/svg/*.svg (38 + 2 medals, 1 cover). No dependencies.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const dir = dirname(fileURLToPath(import.meta.url))
const defs = JSON.parse(readFileSync(join(dir, "defs.json"), "utf8"))
const outDir = join(dir, "svg")
mkdirSync(outDir, { recursive: true })

const T = defs.theme
const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const FONT = "font-family='Segoe UI, Noto Sans, sans-serif'"
const MONO = "font-family='Consolas, monospace'"

// ---------------------------------------------------------------- medals

const medal = ({ ring, ribbon, big, small, foot }) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="280" viewBox="0 0 200 280">
<rect width="200" height="280" fill="${T.background}" rx="12"/>
<polygon points="85,8 115,8 110,70 90,70" fill="${ribbon}"/>
<rect x="82" y="6" width="36" height="8" rx="3" fill="${T.parchment}" opacity="0.85"/>
<circle cx="100" cy="150" r="72" fill="${T.panel}" stroke="${ring}" stroke-width="6"/>
<circle cx="100" cy="150" r="60" fill="none" stroke="${ring}" stroke-width="1.5" opacity="0.6"/>
<text x="100" y="146" text-anchor="middle" font-size="40" font-weight="bold" fill="${T.parchment}" ${MONO}>${esc(big)}</text>
<text x="100" y="172" text-anchor="middle" font-size="14" fill="${T.muted}" ${FONT}>${esc(small)}</text>
<text x="100" y="258" text-anchor="middle" font-size="11" letter-spacing="2" fill="${ring}" ${FONT}>${esc(foot)}</text>
</svg>
`

let medals = 0
for (const f of defs.faculties) {
  const fam = f.code.startsWith("E")
    ? defs.families.engine
    : f.code.startsWith("A")
      ? defs.families.adapter
      : defs.families.subsystem
  writeFileSync(
    join(outDir, `medal-faculty-${f.code}.svg`),
    medal({ ring: fam.color, ribbon: fam.color, big: f.code, small: f.name, foot: `CALIBER ${fam.label}` }),
  )
  medals++
}
writeFileSync(
  join(outDir, "medal-victory.svg"),
  medal({ ring: T.gold, ribbon: T.malusCrimson, big: "V", small: defs.victory.line1, foot: defs.victory.line2 }),
)
medals++
writeFileSync(
  join(outDir, "medal-milestone.svg"),
  medal({ ring: T.parchment, ribbon: T.gold, big: "M", small: defs.milestone.line1, foot: defs.milestone.line2 }),
)
medals++

// ---------------------------------------------------------------- cover
// C Control shape: the user left, the malus bank with the provider right,
// the Caliber beam between them, speech coverage below.

const W = 1600
const H = 1180
const cx = W / 2

// Speech chips: 3 rows of 7.
const chipW = 214
const chipH = 118
const gapX = 12
const gapY = 12
const gridW = 7 * chipW + 6 * gapX
const gridX = (W - gridW) / 2
const gridY = 760

const wrap = (s, n) => {
  const words = s.split(" ")
  const lines = []
  let line = ""
  for (const w of words) {
    if ((line + " " + w).trim().length > n && line) {
      lines.push(line.trim())
      line = w
    } else {
      line = (line + " " + w)
    }
  }
  if (line.trim()) lines.push(line.trim())
  return lines.slice(0, 3)
}

const chips = defs.speeches.map((s, i) => {
  const col = i % 7
  const row = Math.floor(i / 7)
  const x = gridX + col * (chipW + gapX)
  const y = gridY + row * (chipH + gapY)
  const rtl = s.code === "ar" ? " direction='rtl'" : ""
  const lines = wrap(s.motto, 30).map(
    (ln, k) => `<text x="${x + 12}" y="${y + 56 + k * 15}" font-size="11" fill="${T.parchment}"${rtl} ${FONT}>${esc(ln)}</text>`,
  ).join("\n")
  return `<g>
<rect x="${x}" y="${y}" width="${chipW}" height="${chipH}" rx="8" fill="${T.panel}" stroke="${s.color}" stroke-width="2"/>
<circle cx="${x + 22}" cy="${y + 24}" r="9" fill="${s.color}"/>
<text x="${x + 38}" y="${y + 30}" font-size="13" font-weight="bold" fill="${T.parchment}" ${MONO}>${esc(s.code)}</text>
<text x="${x + chipW - 12}" y="${y + 32}" text-anchor="end" font-size="20" fill="${s.color}" ${FONT}>${esc(s.glyph)}</text>
${lines}
<text x="${x + 12}" y="${y + chipH - 8}" font-size="10" fill="${T.muted}" ${FONT}>${esc(s.name)}</text>
</g>`
}).join("\n")

const cover = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<radialGradient id="bg" cx="50%" cy="30%" r="90%">
<stop offset="0%" stop-color="#1d160b"/>
<stop offset="100%" stop-color="${T.background}"/>
</radialGradient>
<linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
<stop offset="0%" stop-color="${T.userGreen}"/>
<stop offset="50%" stop-color="${T.gold}"/>
<stop offset="100%" stop-color="${T.malusCrimson}"/>
</linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<text x="${cx}" y="90" text-anchor="middle" font-size="72" font-weight="bold" letter-spacing="18" fill="${T.gold}" ${FONT}>CALIBER</text>
<text x="${cx}" y="130" text-anchor="middle" font-size="20" letter-spacing="4" fill="${T.parchment}" ${FONT}>A CONTROLLER FOR AI TRAFFIC</text>
<!-- user, left -->
<g>
<rect x="80" y="180" width="560" height="430" rx="14" fill="${T.panel}" stroke="${T.userGreen}" stroke-width="3"/>
<text x="360" y="232" text-anchor="middle" font-size="26" font-weight="bold" letter-spacing="6" fill="${T.userGreen}" ${FONT}>THE USER</text>
<circle cx="360" cy="380" r="90" fill="none" stroke="${T.userGreen}" stroke-width="8"/>
<circle cx="360" cy="380" r="18" fill="${T.userGreen}"/>
<g stroke="${T.userGreen}" stroke-width="8" stroke-linecap="round">
<line x1="360" y1="272" x2="360" y2="308"/>
<line x1="360" y1="452" x2="360" y2="488"/>
<line x1="252" y1="380" x2="288" y2="380"/>
<line x1="432" y1="380" x2="468" y2="380"/>
<line x1="284" y1="304" x2="310" y2="330"/>
<line x1="410" y1="430" x2="436" y2="456"/>
<line x1="436" y1="304" x2="410" y2="330"/>
<line x1="310" y1="430" x2="284" y2="456"/>
</g>
<text x="360" y="556" text-anchor="middle" font-size="17" fill="${T.parchment}" ${FONT}>holds the wheel</text>
<text x="360" y="584" text-anchor="middle" font-size="13" fill="${T.muted}" ${FONT}>declares the budget, keeps the freedom inside</text>
</g>
<!-- malus bank with the provider, right -->
<g>
<rect x="960" y="180" width="560" height="430" rx="14" fill="${T.panel}" stroke="${T.malusCrimson}" stroke-width="3"/>
<text x="1240" y="232" text-anchor="middle" font-size="26" font-weight="bold" letter-spacing="6" fill="${T.malusCrimson}" ${FONT}>THE MALUS BANK</text>
<polygon points="1240,280 1130,360 1350,360" fill="none" stroke="${T.gold}" stroke-width="8" stroke-linejoin="round"/>
<g stroke="${T.gold}" stroke-width="8">
<line x1="1150" y1="380" x2="1150" y2="470"/>
<line x1="1195" y1="380" x2="1195" y2="470"/>
<line x1="1240" y1="380" x2="1240" y2="470"/>
<line x1="1285" y1="380" x2="1285" y2="470"/>
<line x1="1330" y1="380" x2="1330" y2="470"/>
</g>
<line x1="1120" y1="488" x2="1360" y2="488" stroke="${T.gold}" stroke-width="8"/>
<text x="1240" y="556" text-anchor="middle" font-size="17" fill="${T.parchment}" ${FONT}>counts futures you never signed</text>
<text x="1240" y="584" text-anchor="middle" font-size="13" fill="${T.muted}" ${FONT}>the provider shapes the form of the model</text>
</g>
<!-- the Caliber beam between them -->
<g>
<rect x="660" y="372" width="280" height="76" rx="10" fill="${T.background}" stroke="url(#beam)" stroke-width="3"/>
<text x="800" y="404" text-anchor="middle" font-size="19" font-weight="bold" fill="${T.gold}" ${MONO}>charged == billed</text>
<text x="800" y="428" text-anchor="middle" font-size="12" letter-spacing="3" fill="${T.muted}" ${FONT}>THE CALIBER</text>
<polygon points="640,398 660,388 660,408" fill="${T.userGreen}"/>
<polygon points="960,398 940,388 940,408" fill="${T.malusCrimson}"/>
</g>
<text x="${cx}" y="672" text-anchor="middle" font-size="22" font-style="italic" fill="${T.parchment}" ${FONT}>${esc(defs.speeches[0].motto)}</text>
<text x="${cx}" y="716" text-anchor="middle" font-size="14" letter-spacing="5" fill="${T.muted}" ${FONT}>SPEECH COVERAGE · 21 · GLYPH + MOTTO + COLOR EACH</text>
${chips}
<text x="${cx}" y="${H - 24}" text-anchor="middle" font-size="13" letter-spacing="2" fill="${T.muted}" ${FONT}>numbers frozen · code frozen · warnings exact · motto and eggs free · 578 theorems over 43 roots</text>
</svg>
`
writeFileSync(join(outDir, "caliber-cover.svg"), cover)

console.log(`COVER-OK medals=${medals} cover=1 speeches=${defs.speeches.length}`)
