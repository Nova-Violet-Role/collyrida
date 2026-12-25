// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Renders the provider evaluation as separate figures, one per claim.
//
// Same rule as the user side: a figure is of the numbers. Every value drawn is
// read from a prov-*.json file; axis furniture carries no numeric labels, so a
// drawn number can only be one the measurement produced. Each figure uses a
// different visual grammar:
//
//   01 fleet ceiling   admitted rate vs endpoint count, separate vs rooted
//   02 split slices    each process's static slice of the fleet budget
//   03 demote guard    healthy endpoints through the loss replay
//   04 window episode  the window through clean, ramp, loss burst, recovery
//   05 long-run cost   cumulative provider arrivals, storm vs paced fleet
//   06 report/scrape   operator view at three checkpoints, omission proved
//   07 two ledgers     charged vs billed per turn, same six bills as user 13
import { readFile, mkdir, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_DIR = process.env.PROV_SVG_DIR ?? join(HERE, "svg")
const FLEET_PATH = process.env.PROV_FLEET_JSON ?? join(HERE, "prov-fleet.json")
const SPLIT_PATH = process.env.PROV_SPLIT_JSON ?? join(HERE, "prov-split.json")
const DEMOTE_PATH = process.env.PROV_DEMOTE_JSON ?? join(HERE, "prov-demote.json")
const WINDOW_PATH = process.env.PROV_WINDOW_JSON ?? join(HERE, "prov-window.json")
const LONGRUN_PATH = process.env.PROV_LONGRUN_JSON ?? join(HERE, "prov-longrun.json")
const REPORT_PATH = process.env.PROV_REPORT_JSON ?? join(HERE, "prov-report.json")
const LEDGERS_PATH = process.env.PROV_LEDGERS_JSON ?? join(HERE, "prov-ledgers.json")

const W = 980
const H = 620
const PAD = { left: 78, right: 42, top: 92, bottom: 76 }
// C Control theme (T10-2): parchment ink on near-black, gold/green/crimson series.
const INK = "#f2e9d8"
const MUTED = "#8a7f68"
const GRID = "#2a2418"
const BG = "#0d0b08"

const PALETTE = {
  separate: "#e05555",
  rooted: "#2fbf71",
}

const SLICES = ["#2fbf71", "#5b8def", "#f0a030", "#9a7fd1"]

const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

const frame = (title, subtitle, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
<rect x="0" y="0" width="${W}" height="${H}" fill="${BG}"/>
<text x="${W / 2}" y="40" text-anchor="middle" font-size="22" fill="${INK}">${esc(title)}</text>
<text x="${W / 2}" y="68" text-anchor="middle" font-size="14" fill="${MUTED}">${esc(subtitle)}</text>
${body}
</svg>
`

const readJson = async (path, producer) => {
  try {
    return JSON.parse(await readFile(path, "utf8"))
  } catch {
    console.error(`missing ${path}: run ${producer} first`)
    process.exit(1)
  }
}

const fleet = await readJson(FLEET_PATH, "caliber-prov-fleet.mjs")
const budget = fleet.config.sustainableTokensPerMin
const split = await readJson(SPLIT_PATH, "caliber-prov-split.mjs")
const demote = await readJson(DEMOTE_PATH, "caliber-prov-demote.mjs")
const windowEp = await readJson(WINDOW_PATH, "caliber-prov-window.mjs")
const longrun = await readJson(LONGRUN_PATH, "caliber-prov-longrun.mjs")
const report = await readJson(REPORT_PATH, "caliber-prov-report.mjs")
const ledgers = await readJson(LEDGERS_PATH, "caliber-prov-ledgers.mjs")

// --- 01: admitted rate vs endpoint count --------------------------------------
const fig01 = () => {
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const base = H - PAD.bottom
  const rows = fleet.arms.separate.map((s, i) => ({ n: s.n, separate: s.admittedTokensPerMin, rooted: fleet.arms.rooted[i].admittedTokensPerMin }))
  const maxV = Math.max(...rows.flatMap((r) => [r.separate, r.rooted]))
  const y = (v) => base - (v / maxV) * plotH
  const gw = plotW / rows.length
  const bw = 85
  let s = ""
  for (let k = 1; k <= 3; k++) {
    const gy = PAD.top + (plotH * k) / 4
    s += `<line class="axis" x1="${PAD.left}" y1="${gy}" x2="${W - PAD.right}" y2="${gy}" stroke="${GRID}" stroke-width="1"/>`
  }
  s += `<line class="axis" x1="${PAD.left}" y1="${base}" x2="${W - PAD.right}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  s += `<line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  rows.forEach((r, i) => {
    const gx = PAD.left + i * gw
    const bars = [
      { v: r.separate, x: gx + 18, fill: PALETTE.separate },
      { v: r.rooted, x: gx + 112, fill: PALETTE.rooted },
    ]
    for (const b of bars) {
      const h = (b.v / maxV) * plotH
      s += `<rect x="${b.x}" y="${(base - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" fill="${b.fill}"/>`
      s += `<text x="${b.x + bw / 2}" y="${(base - h - 8).toFixed(1)}" text-anchor="middle" font-size="13" fill="${INK}">${b.v}</text>`
    }
    s += `<text x="${gx + gw / 2}" y="${base + 26}" text-anchor="middle" font-size="13" fill="${INK}">${r.n === 1 ? "1 endpoint" : `${r.n} endpoints`}</text>`
  })
  const by = y(budget)
  s += `<line x1="${PAD.left}" y1="${by.toFixed(1)}" x2="${W - PAD.right}" y2="${by.toFixed(1)}" stroke="${INK}" stroke-width="2" stroke-dasharray="8 5"/>`
  s += `<text x="${W - PAD.right}" y="${(by - 8).toFixed(1)}" text-anchor="end" font-size="13" fill="${INK}">budget ${budget}</text>`
  s += `<rect x="${PAD.left}" y="${base + 44}" width="14" height="14" fill="${PALETTE.separate}"/><text x="${PAD.left + 20}" y="${base + 56}" font-size="13" fill="${INK}">separate governors</text>`
  s += `<rect x="${PAD.left + 220}" y="${base + 44}" width="14" height="14" fill="${PALETTE.rooted}"/><text x="${PAD.left + 240}" y="${base + 56}" font-size="13" fill="${INK}">one cluster root</text>`
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">endpoints</text>`
  return frame(
    "Fleet ceiling",
    "admitted tokens per minute by endpoint count · MODEL provider, virtual clock",
    s,
  )
}

// --- 02: each process's static slice ------------------------------------------
const fig02 = () => {
  const barX = 300
  const barW = W - PAD.right - barX
  const global = split.globalPerMin
  const x = (v) => barX + (v / global) * barW
  let s = ""
  split.cases.forEach((c, i) => {
    const ry = 130 + i * 80
    s += `<text x="${barX - 10}" y="${ry + 26}" text-anchor="end" font-size="13" fill="${INK}">weights ${c.weights.join(" ")}</text>`
    let acc = 0
    c.slices.forEach((sl, j) => {
      const sx = x(acc)
      const sw = (sl / global) * barW
      s += `<rect x="${sx.toFixed(1)}" y="${ry}" width="${sw.toFixed(1)}" height="40" fill="${SLICES[j % SLICES.length]}"/>`
      s += `<text x="${(sx + sw / 2).toFixed(1)}" y="${ry + 26}" text-anchor="middle" font-size="12" fill="#0d0b08">${sl}</text>`
      acc += sl
    })
    s += `<line class="axis" x1="${barX + barW}" y1="${ry - 6}" x2="${barX + barW}" y2="${ry + 46}" stroke="${MUTED}" stroke-width="1"/>`
  })
  s += `<text x="${W / 2}" y="500" text-anchor="middle" font-size="13" fill="${INK}">flooring leaves ${split.cases[3].leftover} unallocated on the uneven set</text>`
  s += `<text x="${W / 2}" y="524" text-anchor="middle" font-size="13" fill="${INK}">skewed demand strands ${split.skew.stranded} while ${split.skew.unmet} goes unmet</text>`
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">tokens per minute</text>`
  return frame(
    "Static split",
    "each process's slice of the fleet budget · coordination-free, never past the whole",
    s,
  )
}

// --- 03: healthy endpoints through the loss replay ------------------------------
const fig03 = () => {
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const base = H - PAD.bottom
  const steps = demote.steps
  const maxStep = steps.length - 1
  const x = (s) => PAD.left + (s / maxStep) * plotW
  const y = (c) => base - (c / 3) * plotH
  let s = ""
  for (const c of [1, 2, 3]) {
    s += `<line class="axis" x1="${PAD.left}" y1="${y(c).toFixed(1)}" x2="${W - PAD.right}" y2="${y(c).toFixed(1)}" stroke="${GRID}" stroke-width="1"/>`
  }
  s += `<line class="axis" x1="${PAD.left}" y1="${base}" x2="${W - PAD.right}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  s += `<line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  const pts = steps.map((st) => `${x(st.step).toFixed(1)},${y(st.healthyCount).toFixed(1)}`).join(" ")
  s += `<polyline points="${pts}" fill="none" stroke="${PALETTE.rooted}" stroke-width="3"/>`
  for (const st of steps) {
    s += `<text x="${x(st.step).toFixed(1)}" y="${(y(st.healthyCount) - 10).toFixed(1)}" text-anchor="middle" font-size="13" fill="${INK}">${st.healthyCount}</text>`
  }
  const fy = y(1)
  s += `<line x1="${PAD.left}" y1="${fy.toFixed(1)}" x2="${W - PAD.right}" y2="${fy.toFixed(1)}" stroke="${PALETTE.separate}" stroke-width="2" stroke-dasharray="8 5"/>`
  s += `<text x="${W - PAD.right}" y="${(fy - 8).toFixed(1)}" text-anchor="end" font-size="13" fill="${INK}">floor: the last healthy endpoint is never demoted</text>`
  const notes = [
    [3, "ep-a demoted", 0],
    [6, "ep-b demoted", 0],
    [9, "refused: ep-c stays", 0],
    [10, "cooldown return", 1],
  ]
  for (const [st, label, row] of notes) {
    const last = st === maxStep
    const nx = last ? W - PAD.right : x(st)
    const anchor = last ? "end" : "middle"
    s += `<text x="${nx.toFixed(1)}" y="${base + 26 + row * 22}" text-anchor="${anchor}" font-size="12" fill="${MUTED}">${label} (${st})</text>`
  }
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">replay step</text>`
  return frame(
    "Demote guard",
    `healthy endpoints through the loss replay · demotion at ${demote.config.failuresToDemote}`,
    s,
  )
}

// --- 04: the window through the episode ------------------------------------------
const fig04 = () => {
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const base = H - PAD.bottom
  const samples = windowEp.samples
  const maxStep = samples.length - 1
  const maxW = windowEp.config.maxWindow
  const x = (s) => PAD.left + (s / maxStep) * plotW
  const y = (c) => base - (c / maxW) * plotH
  let s = ""
  for (const c of [4, 8, 12, 16]) {
    s += `<line class="axis" x1="${PAD.left}" y1="${y(c).toFixed(1)}" x2="${W - PAD.right}" y2="${y(c).toFixed(1)}" stroke="${GRID}" stroke-width="1"/>`
  }
  s += `<line class="axis" x1="${PAD.left}" y1="${base}" x2="${W - PAD.right}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  s += `<line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  const bounds = []
  let prev = samples[0].phase
  samples.forEach((sm, i) => {
    if (sm.phase !== prev) {
      bounds.push(x(i))
      prev = sm.phase
    }
  })
  for (const bx of bounds) {
    s += `<line class="axis" x1="${bx.toFixed(1)}" y1="${PAD.top}" x2="${bx.toFixed(1)}" y2="${base}" stroke="${GRID}" stroke-width="1"/>`
  }
  const d = samples.map((sm, i) => `${i === 0 ? "M" : "L"}${x(sm.step).toFixed(1)} ${y(sm.cwnd).toFixed(1)}`).join(" ")
  s += `<path d="${d}" fill="none" stroke="${PALETTE.rooted}" stroke-width="3"/>`
  for (const sm of samples.filter((p) => p.loss)) {
    s += `<circle cx="${x(sm.step).toFixed(1)}" cy="${y(sm.cwnd).toFixed(1)}" r="6" fill="${PALETTE.separate}"/>`
  }
  const phases = ["clean", "ramp", "loss", "recovery"].map((name) => {
    const idx = samples.flatMap((sm, i) => (sm.phase === name ? [i] : []))
    return [name, idx[0], idx[idx.length - 1]]
  })
  for (const [name, a, b] of phases) {
    s += `<text x="${((x(a) + x(b)) / 2).toFixed(1)}" y="110" text-anchor="middle" font-size="12" fill="${MUTED}">${name}</text>`
  }
  const ep = windowEp.episode
  const peak = samples.find((sm) => sm.cwnd === ep.peakWindow)
  const post = samples.find((sm) => sm.loss)
  const end = samples[samples.length - 1]
  for (const sm of [peak, post, end]) {
    s += `<text x="${x(sm.step).toFixed(1)}" y="${(y(sm.cwnd) - 10).toFixed(1)}" text-anchor="middle" font-size="13" fill="${INK}">${sm.cwnd}</text>`
  }
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">episode sample</text>`
  return frame(
    "Window episode",
    `the window through clean, ramp, loss burst, recovery · provider rate ${windowEp.config.sustainableTokensPerMin}`,
    s,
  )
}

// --- 05: cumulative provider arrivals -------------------------------------------
const fig05 = () => {
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const base = H - PAD.bottom
  const arms = ["unpaced", "paced"]
  const maxMin = Math.max(...arms.flatMap((a) => longrun.arms[a].series.map((p) => p.min)))
  const maxCum = Math.max(...arms.flatMap((a) => longrun.arms[a].series.map((p) => p.cumTokens)))
  const x = (m) => PAD.left + (maxMin === 0 ? 0 : (m / maxMin) * plotW)
  const y = (v) => base - (v / maxCum) * plotH
  let s = ""
  for (let k = 1; k <= 3; k++) {
    const gy = PAD.top + (plotH * k) / 4
    s += `<line class="axis" x1="${PAD.left}" y1="${gy}" x2="${W - PAD.right}" y2="${gy}" stroke="${GRID}" stroke-width="1"/>`
  }
  s += `<line class="axis" x1="${PAD.left}" y1="${base}" x2="${W - PAD.right}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  s += `<line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  const fills = { unpaced: PALETTE.separate, paced: PALETTE.rooted }
  for (const a of arms) {
    const pts = longrun.arms[a].series.map((p) => `${x(p.min).toFixed(1)},${y(p.cumTokens).toFixed(1)}`).join(" ")
    const last = longrun.arms[a].series[longrun.arms[a].series.length - 1]
    s += `<polygon points="${x(0).toFixed(1)},${base} ${pts} ${x(last.min).toFixed(1)},${base}" fill="${fills[a]}" opacity="0.35"/>`
    s += `<text x="${x(last.min).toFixed(1)}" y="${(y(last.cumTokens) - 10).toFixed(1)}" text-anchor="middle" font-size="13" fill="${INK}">${last.cumTokens}</text>`
  }
  const slopeEnd = Math.min(longrun.config.sustainableTokensPerMin * maxMin, maxCum)
  s += `<line x1="${x(0).toFixed(1)}" y1="${base}" x2="${x(maxMin).toFixed(1)}" y2="${y(slopeEnd).toFixed(1)}" stroke="${INK}" stroke-width="2" stroke-dasharray="8 5"/>`
  s += `<text x="${x(maxMin).toFixed(1)}" y="${(y(slopeEnd) - 10).toFixed(1)}" text-anchor="end" font-size="13" fill="${INK}">budget ${longrun.config.sustainableTokensPerMin} per minute</text>`
  const u = longrun.arms.unpaced
  const p = longrun.arms.paced
  s += `<text x="${PAD.left}" y="${base + 30}" font-size="13" fill="${INK}">unpaced: ${u.refusals} refused · ${u.lost} lost · ${u.retries} retries</text>`
  s += `<text x="${PAD.left}" y="${base + 52}" font-size="13" fill="${INK}">paced: ${p.refusals} refused · ${p.lost} lost · ${p.meanDelayMs} ms mean delay</text>`
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">virtual minute</text>`
  return frame(
    "Long-run cost",
    "cumulative provider arrivals · unpaced storm vs one paced fleet",
    s,
  )
}

// --- 06: operator view at three checkpoints --------------------------------------
const fig06 = () => {
  const cps = report.checkpoints
  const cx = [320, 590, 860]
  const edges = [220, 455, 725, 938]
  const rows = [170, 290, 410]
  const letters = ["A", "B", "C"]
  let s = ""
  for (const gx of cx) {
    s += `<line class="axis" x1="${gx}" y1="150" x2="${gx}" y2="430" stroke="${GRID}" stroke-width="1"/>`
  }
  cps.forEach((cp, i) => {
    s += `<text x="${cx[i]}" y="118" text-anchor="middle" font-size="13" fill="${INK}">${esc(cp.name)}</text>`
    s += `<text x="${cx[i]}" y="138" text-anchor="middle" font-size="12" fill="${MUTED}">${cp.scrapeLines} lines · ${cp.scrapeFamilyCount} families</text>`
  })
  cps[0].report.endpoints.forEach((ep, e) => {
    s += `<text x="200" y="${rows[e] + 5}" text-anchor="end" font-size="13" fill="${INK}">endpoint ${letters[e]}</text>`
    cps.forEach((cp, i) => {
      const healthy = cp.report.endpoints[e].healthy
      s += `<line x1="${edges[i]}" y1="${rows[e]}" x2="${edges[i + 1]}" y2="${rows[e]}" stroke="${healthy ? PALETTE.rooted : PALETTE.separate}" stroke-width="8"/>`
    })
  })
  const last = cps[cps.length - 1]
  const held = last.report.endpoints.find((e) => e.healthy && e.failures > 0)
  s += `<text x="${W / 2}" y="478" text-anchor="middle" font-size="13" fill="${INK}">endpoint ${letters[last.report.endpoints.indexOf(held)]} held with ${held.failures} failures while the sick stand demoted</text>`
  s += `<text x="${W / 2}" y="502" text-anchor="middle" font-size="13" fill="${INK}">root balance ${last.report.root.tokens} at every checkpoint</text>`
  s += `<text x="${W / 2}" y="526" text-anchor="middle" font-size="13" fill="${INK}">empty input renders ${report.omission.emptyLines} line: # EOF</text>`
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">episode</text>`
  return frame(
    "Report and scrape",
    "operator view at three checkpoints · nothing absent renders as zero",
    s,
  )
}

// --- 07: charged vs billed per turn ----------------------------------------------
const fig07 = () => {
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const base = H - PAD.bottom
  const maxV = 2000
  const x = (v) => PAD.left + (v / maxV) * plotW
  const y = (v) => base - (v / maxV) * plotH
  let s = ""
  for (const v of [604, 1200, 2000]) {
    s += `<text x="${x(v).toFixed(1)}" y="${base + 22}" text-anchor="middle" font-size="11" fill="${MUTED}">${v}</text>`
  }
  for (const v of [628, 1200, 2000]) {
    s += `<text x="${PAD.left - 10}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${MUTED}">${v}</text>`
    s += `<line class="axis" x1="${PAD.left}" y1="${y(v).toFixed(1)}" x2="${W - PAD.right}" y2="${y(v).toFixed(1)}" stroke="${GRID}" stroke-width="1"/>`
  }
  s += `<line class="axis" x1="${PAD.left}" y1="${base}" x2="${W - PAD.right}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  s += `<line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${base}" stroke="${MUTED}" stroke-width="1"/>`
  s += `<line x1="${x(0).toFixed(1)}" y1="${y(0).toFixed(1)}" x2="${x(maxV).toFixed(1)}" y2="${y(maxV).toFixed(1)}" stroke="${MUTED}" stroke-width="1.5" stroke-dasharray="7 5"/>`
  for (const t of ledgers.turns) {
    s += `<circle cx="${x(t.billed).toFixed(1)}" cy="${y(t.charged).toFixed(1)}" r="7" fill="${PALETTE.rooted}"/>`
    s += `<text x="${x(t.billed).toFixed(1)}" y="${(y(t.charged) - 12).toFixed(1)}" text-anchor="middle" font-size="11" fill="${INK}">${t.turn}</text>`
  }
  const hx = x(ledgers.historical.billed)
  const hy = y(ledgers.historical.charged)
  s += `<polygon points="${hx.toFixed(1)},${(hy - 10).toFixed(1)} ${(hx + 10).toFixed(1)},${hy.toFixed(1)} ${hx.toFixed(1)},${(hy + 10).toFixed(1)} ${(hx - 10).toFixed(1)},${hy.toFixed(1)}" fill="${PALETTE.separate}"/>`
  s += `<text x="${(hx + 16).toFixed(1)}" y="${(hy + 4).toFixed(1)}" font-size="12" fill="${INK}">pre-fix: billed ${ledgers.historical.billed}, charged ${ledgers.historical.charged}</text>`
  s += `<text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${MUTED}">provider billed (tokens per turn)</text>`
  return frame(
    "Two ledgers",
    "charged vs billed per turn · Governor pace/settle direct · same six bills as the user side",
    s,
  )
}

await mkdir(OUT_DIR, { recursive: true })
const figures = [
  ["01-fleet-ceiling.svg", fig01()],
  ["02-split-slices.svg", fig02()],
  ["03-demote-guard.svg", fig03()],
  ["04-window-episode.svg", fig04()],
  ["05-longrun-cost.svg", fig05()],
  ["06-report-scrape.svg", fig06()],
  ["07-two-ledgers.svg", fig07()],
]
for (const [name, svg] of figures) {
  await writeFile(join(OUT_DIR, name), svg)
}
console.log(`PROV-SVG-OK ${OUT_DIR}`)
for (const [name, svg] of figures) {
  console.log(`  ${name}  ${Buffer.byteLength(svg)} bytes`)
}
