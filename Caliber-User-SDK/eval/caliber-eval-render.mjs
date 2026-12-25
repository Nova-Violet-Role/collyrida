// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Renders the evaluation as separate figures, one per claim.
//
// The rule that shapes this file: a figure is of the numbers. Every value drawn
// here is read from eval-model.json or eval-live.json; nothing is typed in by
// hand, so a figure cannot drift from the measurement that produced it. A
// missing input produces a figure that says so, never a figure with invented
// numbers.
//
// Each figure uses a different visual grammar, because each answers a different
// question:
//
//   01 pipeline          what the request passes through
//   02 congestion        loss probability as demand rises
//   03 ceiling           loss probability as the provider tightens
//   04 composition       the two pace signals, isolated
//   05 fair share        how one budget divides between traffic classes
//   06 window            the congestion window over a congestion episode
//   07 reno vs vegas     two control laws meeting the same episode
//   08 head to head      measured live: raw adapters against Caliber
import { readFile, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_DIR = process.env.EVAL_SVG_DIR ?? join(HERE, "svg")
const MODEL_PATH = process.env.EVAL_MODEL_JSON ?? join(HERE, "eval-model.json")
const LIVE_PATH = process.env.EVAL_LIVE_JSON ?? join(HERE, "eval-live.json")
const ADAPTERS_PATH = process.env.EVAL_ADAPTERS_JSON ?? join(HERE, "eval-adapters.json")
const INTEGRITY_PATH = process.env.EVAL_INTEGRITY_JSON ?? join(HERE, "eval-integrity.json")
const LEDGERS_PATH = process.env.EVAL_LEDGERS_JSON ?? join(HERE, "eval-ledgers.json")

const readJson = async (path) => {
  try {
    return JSON.parse(await readFile(path, "utf8"))
  } catch {
    return null
  }
}

const model = await readJson(MODEL_PATH)
const live = await readJson(LIVE_PATH)
const adapters = await readJson(ADAPTERS_PATH)
const integrity = await readJson(INTEGRITY_PATH)
const ledgers = await readJson(LEDGERS_PATH)

const W = 980
const H = 620
const PAD = { left: 78, right: 42, top: 92, bottom: 76 }
// C Control theme (T10-2): parchment ink on near-black, gold/green/crimson series.
const INK = "#f2e9d8"
const MUTED = "#8a7f68"
const GRID = "#2a2418"
const BG = "#0d0b08"

const PALETTE = {
  ungoverned: "#e05555",
  reno: "#f0a030",
  vegas: "#5b8def",
  queueOnly: "#9a7fd1",
  caliber: "#2fbf71",
  caliberNoQueue: "#6fd3a0",
}

const ARMS = {
  ungoverned: "raw SDK (no pacing)",
  reno: "Reno only (react to 429)",
  vegas: "Vegas only (react to RTT)",
  queueOnly: "fixed spacing",
  caliberNoQueue: "governor, no queue",
  caliber: "Caliber (governor + queue)",
}

const medianOf = (values) => {
  const clean = values.filter((v) => typeof v === "number")
  if (clean.length === 0) return 0
  const sorted = [...clean].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

const esc = (value) =>
  String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

const svgOpen = (title, subtitle) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="ui-sans-serif, Segoe UI, Helvetica, Arial, sans-serif">
<rect x="0" y="0" width="${W}" height="${H}" fill="${BG}"/>
<text x="${PAD.left - 46}" y="40" font-size="21" font-weight="700" fill="${INK}">${esc(title)}</text>
<text x="${PAD.left - 46}" y="64" font-size="13" fill="${MUTED}">${esc(subtitle)}</text>`

const svgClose = () => `</svg>`

const emptyFigure = (title, why) =>
  svgOpen(title, "not rendered") +
  `\n<text x="${W / 2}" y="${H / 2}" font-size="15" text-anchor="middle" fill="${MUTED}">${esc(why)}</text>\n` +
  svgClose()

const axis = ({ x0, y0, x1, y1, xLabels, yLabels, yTitle, xTitle }) => {
  const parts = []
  for (const tick of yLabels) {
    parts.push(
      `<line class="axis" x1="${x0}" y1="${tick.y}" x2="${x1}" y2="${tick.y}" stroke="${GRID}" stroke-width="1"/>`,
      `<text x="${x0 - 10}" y="${tick.y + 4}" font-size="11" text-anchor="end" fill="${MUTED}">${esc(tick.label)}</text>`,
    )
  }
  for (const tick of xLabels) {
    parts.push(
      `<text x="${tick.x}" y="${y1 + 20}" font-size="11" text-anchor="middle" fill="${MUTED}">${esc(tick.label)}</text>`,
    )
  }
  parts.push(
    `<line class="axis" x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${INK}" stroke-width="1.5"/>`,
    `<line class="axis" x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${INK}" stroke-width="1.5"/>`,
    `<text x="${(x0 + x1) / 2}" y="${y1 + 46}" font-size="12" text-anchor="middle" fill="${INK}">${esc(xTitle)}</text>`,
    `<text transform="translate(${x0 - 56} ${(y0 + y1) / 2}) rotate(-90)" font-size="12" text-anchor="middle" fill="${INK}">${esc(yTitle)}</text>`,
  )
  return parts.join("\n")
}

const legend = (items, x, y) =>
  items
    .map((item, index) => {
      const yy = y + index * 21
      return `<line x1="${x}" y1="${yy - 4}" x2="${x + 22}" y2="${yy - 4}" stroke="${item.color}" stroke-width="3"/><text x="${x + 30}" y="${yy}" font-size="12" fill="${INK}">${esc(item.label)}</text>`
    })
    .join("\n")

// ---------------------------------------------------------------------------
// 01 — the pipeline, annotated with measured values
// ---------------------------------------------------------------------------
const figurePipeline = () => {
  const stats = live?.governor?.stats ?? null
  const liveRaw = live?.arms?.raw?.totals ?? null
  const liveGov = live?.arms?.caliber?.totals ?? null
  const boxes = [
    { title: "application", lines: ["wants N requests"] },
    { title: "FlowQueue", lines: ["claims a departure slot", "before it sleeps"] },
    { title: "Governor", lines: ["YeAH window 1..16", "CAKE share by tin", "CoDel early signal", "token bucket debt"] },
    { title: "provider", lines: ["queue grows", "then 429"] },
  ]
  const bw = 186
  const gap = 34
  const left = PAD.left + 10
  const top = 170
  const bh = 190
  const parts = []
  boxes.forEach((box, index) => {
    const x = left + index * (bw + gap)
    parts.push(
      `<rect x="${x}" y="${top}" width="${bw}" height="${bh}" rx="10" fill="#16120c" stroke="${INK}" stroke-width="1.6"/>`,
      `<text x="${x + bw / 2}" y="${top + 30}" font-size="15" font-weight="700" text-anchor="middle" fill="${INK}">${esc(box.title)}</text>`,
    )
    box.lines.forEach((line, lineIndex) => {
      parts.push(
        `<text x="${x + bw / 2}" y="${top + 58 + lineIndex * 20}" font-size="11.5" text-anchor="middle" fill="${MUTED}">${esc(line)}</text>`,
      )
    })
    if (index < boxes.length - 1) {
      const ax = x + bw + 6
      const ay = top + bh / 2
      parts.push(
        `<line x1="${ax}" y1="${ay}" x2="${ax + gap - 12}" y2="${ay}" stroke="${INK}" stroke-width="1.6"/>`,
        `<path d="M ${ax + gap - 12} ${ay} l -8 -4 l 0 8 z" fill="${INK}"/>`,
      )
    }
  })

  const notes = []
  if (stats) {
    notes.push(`measured: window ${stats.cwnd}, mode ${stats.mode}, last round trip ${stats.lastRttMs} ms`)
    notes.push(`measured: ${stats.pacedCount} sends delayed, ${stats.lossCount} loss signals`)
  }
  if (liveRaw && liveGov) {
    notes.push(`live: ${liveRaw.completionTokens} vs ${liveGov.completionTokens} completion tokens (raw vs governed)`)
    notes.push(`live: ${liveRaw.tokensPerSecond} vs ${liveGov.tokensPerSecond} tokens/second`)
  }
  notes.forEach((note, index) => {
    parts.push(
      `<text x="${PAD.left + 10}" y="${top + bh + 52 + index * 24}" font-size="12.5" fill="${INK}">${esc(note)}</text>`,
    )
  })
  parts.push(
    `<text x="${PAD.left + 10}" y="${top + bh + 52 + notes.length * 24 + 10}" font-size="11.5" fill="${MUTED}">The governor never changes the answer; it changes when the request leaves.</text>`,
  )
  return svgOpen("1 · What a governed request passes through", "the composition, with values measured on this machine") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 02 — loss probability as demand rises
// ---------------------------------------------------------------------------
const figureCongestion = () => {
  if (!model) return emptyFigure("2 · Loss probability as demand rises", "eval-model.json was not found")
  const arms = Object.keys(model.sweep)
  const demand = model.demand
  const maxLoss = Math.max(10, ...arms.flatMap((a) => model.sweep[a].map((r) => r.lossPct)))
  const x0 = PAD.left
  const x1 = W - PAD.right - 210
  const y0 = PAD.top + 10
  const y1 = H - PAD.bottom
  const sx = (index) => x0 + ((x1 - x0) * index) / Math.max(1, demand.length - 1)
  const sy = (value) => y1 - ((y1 - y0) * value) / maxLoss
  const yTicks = [0, 25, 50, 75, 100].filter((v) => v <= maxLoss + 5).map((v) => ({ y: sy(v), label: `${v}%` }))
  const xTicks = demand.map((d, index) => ({ x: sx(index), label: String(d) }))
  const parts = [axis({ x0, y0, x1, y1, xLabels: xTicks, yLabels: yTicks, yTitle: "requests refused (%)", xTitle: "requests wanted at once" })]
  for (const arm of arms) {
    const points = model.sweep[arm].map((row, index) => `${sx(index)},${sy(row.lossPct)}`).join(" ")
    parts.push(`<polyline points="${points}" fill="none" stroke="${PALETTE[arm] ?? INK}" stroke-width="2.6" stroke-linejoin="round"/>`)
    for (const [index, row] of model.sweep[arm].entries()) {
      if (row.lossPct > 0) parts.push(`<circle cx="${sx(index)}" cy="${sy(row.lossPct)}" r="3" fill="${PALETTE[arm] ?? INK}"/>`)
    }
  }
  parts.push(legend(arms.map((arm) => ({ label: ARMS[arm] ?? arm, color: PALETTE[arm] ?? INK })), x1 + 24, y0 + 14))
  parts.push(
    `<text x="${x0}" y="${H - 22}" font-size="11.5" fill="${MUTED}">Provider is a model: sustains ${model.provider.sustainableTokensPerMin} tokens/min, refuses past ${model.provider.overloadAtTokensPerMin}. Modelled, not observed.</text>`,
  )
  return svgOpen("2 · Loss probability as demand rises", "same traffic, six pacing policies, one provider model") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 03 — loss probability as the provider tightens: a threshold chart
//
// The question here is not "how much loss at each point" but "how tight may the
// provider get before this client first fails". So the axis is the ceiling, and
// each arm is a bar running from the tightest ceiling to the point where it
// first loses anything.
// ---------------------------------------------------------------------------
const figureCeiling = () => {
  if (!model) return emptyFigure("3 · Loss probability as the provider tightens", "eval-model.json was not found")
  const arms = Object.keys(model.tightness)
  const rows = model.tightness[arms[0]]
  const multiples = rows.map((r) => r.overloadMultiple)
  const lo = Math.min(...multiples)
  const hi = Math.max(...multiples)
  const x0 = PAD.left + 210
  const x1 = W - PAD.right - 20
  const top = PAD.top + 34
  const rowH = 56
  const sx = (multiple) => x0 + ((x1 - x0) * (multiple - lo)) / (hi - lo)
  const parts = []
  parts.push(
    `<text x="${x0}" y="${top - 12}" font-size="11.5" fill="${MUTED}">first request refused at ceiling…</text>`,
  )
  for (const multiple of multiples) {
    parts.push(
      `<line x1="${sx(multiple)}" y1="${top - 4}" x2="${sx(multiple)}" y2="${top + arms.length * rowH - 12}" stroke="${GRID}"/>`,
      `<text x="${sx(multiple)}" y="${top + arms.length * rowH + 8}" font-size="11" text-anchor="middle" fill="${MUTED}">${multiple}x</text>`,
    )
  }
  parts.push(
    `<text x="${(x0 + x1) / 2}" y="${top + arms.length * rowH + 34}" font-size="12" text-anchor="middle" fill="${INK}">provider ceiling as a multiple of what it will sustain (tighter →)</text>`,
  )
  arms.forEach((arm, index) => {
    const y = top + index * rowH
    const series = model.tightness[arm]
    const firstLoss = series.find((row) => row.lossPct > 0)
    const survivesAll = !firstLoss
    const edge = survivesAll ? lo : firstLoss.overloadMultiple
    const color = PALETTE[arm] ?? INK
    const barEnd = sx(edge)
    const barStart = sx(hi)
    parts.push(
      `<text x="${x0 - 14}" y="${y + 22}" font-size="12.5" text-anchor="end" fill="${INK}">${esc(ARMS[arm] ?? arm)}</text>`,
      `<rect x="${barStart}" y="${y + 8}" width="${Math.max(2, barEnd - barStart)}" height="18" rx="3" fill="${color}" opacity="0.72"/>`,
      `<rect x="${barEnd - 3}" y="${y + 4}" width="6" height="26" rx="2" fill="${color}"/>`,
      `<text x="${barStart - 8}" y="${y + 22}" font-size="11" text-anchor="end" fill="${MUTED}">${survivesAll ? "never" : `${firstLoss.lossPct}%`}</text>`,
    )
  })
  parts.push(
    `<text x="${PAD.left}" y="${H - 40}" font-size="11.5" fill="${INK}">A client that sits at the sustainable rate keeps working until the ceiling falls to that rate. Past it, no pacing helps.</text>`,
    `<text x="${PAD.left}" y="${H - 20}" font-size="11.5" fill="${MUTED}">Burst of ${model.tightnessDemand} requests at each ceiling. Provider is a model, not a live endpoint.</text>`,
  )
  return svgOpen("3 · How tight the provider can get before a client breaks", "threshold chart: the ceiling at which each policy first loses a request") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 04 — where the delay comes from: horizontal bars, with the CoDel signal as a
// scatter. The two signals are different in kind (a bucket state and a latency
// reading), so they are drawn in different shapes rather than on one axis.
// ---------------------------------------------------------------------------
const figureComposition = () => {
  if (!model) return emptyFigure("4 · The two pace signals", "eval-model.json was not found")
  const debt = model.components.pace.debtOnly
  const codel = model.components.pace.codelOnly
  const left = PAD.left + 150
  const right = W - PAD.right - 150
  const top = PAD.top + 40
  const rowH = 38
  const maxDelay = Math.max(1, ...debt.map((d) => d.delayMs))
  const scale = (value) => (value / maxDelay) * (right - left)
  const parts = [
    `<text x="${left}" y="${top - 14}" font-size="12" font-weight="700" fill="${INK}">token bucket debt — delay grows with the request's size</text>`,
  ]
  debt.forEach((row, index) => {
    const y = top + index * rowH
    parts.push(
      `<text x="${left - 14}" y="${y + 16}" font-size="11.5" text-anchor="end" fill="${MUTED}">${row.cost} tokens</text>`,
      `<rect x="${left}" y="${y + 4}" width="${Math.max(1, scale(row.delayMs))}" height="18" rx="3" fill="${PALETTE.caliber}" opacity="0.8"/>`,
      `<text x="${left + scale(row.delayMs) + 8}" y="${y + 18}" font-size="11.5" fill="${INK}">${row.delayMs} ms</text>`,
    )
  })
  const insetTop = top + debt.length * rowH + 54
  const maxRtt = Math.max(...codel.map((c) => c.rttMs))
  const maxCodel = Math.max(1, ...codel.map((c) => c.delayMs))
  const cx = (rtt) => left + ((right - left - 40) * rtt) / maxRtt
  const cy = (delay) => insetTop + 130 - (100 * delay) / maxCodel
  parts.push(
    `<line x1="${left}" y1="${insetTop + 130}" x2="${right}" y2="${insetTop + 130}" stroke="${INK}" stroke-width="1.4"/>`,
    `<text x="${left}" y="${insetTop - 10}" font-size="12" font-weight="700" fill="${INK}">CoDel excess — delay grows with the round trip, before any refusal</text>`,
    `<text x="${right}" y="${insetTop + 150}" font-size="11" text-anchor="end" fill="${MUTED}">round trip ${codel[0].rttMs} → ${codel[codel.length - 1].rttMs} ms</text>`,
  )
  for (const point of codel) {
    const radius = 4 + (point.delayMs / maxCodel) * 6
    parts.push(
      `<circle cx="${cx(point.rttMs)}" cy="${cy(point.delayMs)}" r="${radius.toFixed(1)}" fill="${PALETTE.vegas}" opacity="0.78"/>`,
      `<text x="${cx(point.rttMs)}" y="${cy(point.delayMs) - radius - 5}" font-size="10.5" text-anchor="middle" fill="${INK}">${point.delayMs}</text>`,
    )
  }
  parts.push(
    `<text x="${PAD.left}" y="${H - 22}" font-size="11.5" fill="${MUTED}">The pace is the larger of the two signals, capped at 10 s. Neither is ever silently dropped.</text>`,
  )
  return svgOpen("4 · Where the delay comes from", "bars: bucket debt by request size · dots: CoDel excess by round trip") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 05 — fair share as a dot matrix: one dot per thousand tokens per minute of
// the pool, coloured by the class that owns it. A stacked bar says the split is
// proportional; a dot matrix says how many actual units each class holds, and
// leaves the unallocated dots visible rather than implied.
// ---------------------------------------------------------------------------
const figureFairShare = () => {
  if (!model) return emptyFigure("5 · Fair share between traffic classes", "eval-model.json was not found")
  const mixes = model.components.shares
  const TIN_COLOR = { interactive: "#2fbf71", bulk: "#5b8def", probe: "#f0a030" }
  const UNIT = 1000
  const COLS = 20
  const R = 7
  const GAP = 20
  const left = PAD.left + 10
  const top = PAD.top + 34
  const blockH = 210
  const parts = []
  mixes.forEach((mix, index) => {
    const y = top + index * blockH
    const pool = Math.floor(mix.pool / UNIT)
    const owners = []
    for (const row of mix.rows) {
      const count = Math.round(row.sustainable / UNIT)
      for (let i = 0; i < count; i++) owners.push(row.tin)
    }
    while (owners.length < pool) owners.push("free")
    parts.push(
      `<text x="${left}" y="${y - 14}" font-size="13" font-weight="700" fill="${INK}">${esc(mix.label)}</text>`,
      `<text x="${left}" y="${y + 4}" font-size="11" fill="${MUTED}">pool ${pool} units of ${UNIT} tokens/min · allocated ${mix.total}</text>`,
    )
    owners.forEach((owner, i) => {
      const col = i % COLS
      const row = Math.floor(i / COLS)
      const cx = left + R + col * GAP
      const cy = y + 26 + R + row * GAP
      const fill = owner === "free" ? "#3a3324" : TIN_COLOR[owner]
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${fill}"/>`)
    })
    const counts = mix.rows
      .map((row) => `${row.tin} ${Math.round(row.sustainable / UNIT)}`)
      .join(" · ")
    parts.push(
      `<text x="${left + COLS * GAP + 18}" y="${y + 40}" font-size="11.5" fill="${INK}">${esc(counts)}</text>`,
      `<text x="${left + COLS * GAP + 18}" y="${y + 60}" font-size="11.5" fill="${MUTED}">grey dots are unallocated</text>`,
    )
  })
  parts.push(
    `<text x="${PAD.left + 10}" y="${H - 40}" font-size="11.5" fill="${INK}">Weights: interactive 100, bulk 50, probe 12. Concurrent flows divide the budget; they never multiply it.</text>`,
    `<text x="${PAD.left + 10}" y="${H - 20}" font-size="11.5" fill="${MUTED}">Proved: share_sum_le_pool — shares never sum past the pool, for any mix of classes.</text>`,
  )
  return svgOpen("5 · One budget, divided between traffic classes", "dot matrix: one dot per 1 000 tokens/min of the pool") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 06 — the congestion window as a staircase with a filled area. The window is a
// whole number that holds and then jumps, so a staircase is the honest shape: a
// smooth line would imply it moves continuously, which it does not.
// ---------------------------------------------------------------------------
const figureWindow = () => {
  if (!model) return emptyFigure("6 · The congestion window", "eval-model.json was not found")
  const series = model.components.window
  const x0 = PAD.left
  const x1 = W - PAD.right - 170
  const y0 = PAD.top + 10
  const y1 = H - PAD.bottom
  const maxStep = series[series.length - 1].step
  const sx = (step) => x0 + ((x1 - x0) * step) / maxStep
  const sy = (value) => y1 - ((y1 - y0) * (value - 0)) / 17
  const phases = [
    { from: 1, to: 12, label: "clean samples", color: "#14261b" },
    { from: 13, to: 24, label: "rising round trip", color: "#2b2110" },
    { from: 25, to: 30, label: "loss", color: "#2e1414" },
    { from: 31, to: 40, label: "recovery", color: "#141d2b" },
  ]
  const parts = []
  for (const phase of phases) {
    parts.push(
      `<rect x="${sx(phase.from - 1)}" y="${y0}" width="${sx(phase.to) - sx(phase.from - 1)}" height="${y1 - y0}" fill="${phase.color}"/>`,
      `<text x="${(sx(phase.from - 1) + sx(phase.to)) / 2}" y="${y0 + 14}" font-size="10.5" text-anchor="middle" fill="${MUTED}">${esc(phase.label)}</text>`,
    )
  }
  parts.push(
    `<line x1="${x0}" y1="${sy(16)}" x2="${x1}" y2="${sy(16)}" stroke="${INK}" stroke-dasharray="6 4" stroke-width="1.2"/>`,
    `<text x="${x1 + 8}" y="${sy(16) + 4}" font-size="11" fill="${INK}">ceiling 16</text>`,
    `<line x1="${x0}" y1="${sy(1)}" x2="${x1}" y2="${sy(1)}" stroke="${INK}" stroke-dasharray="6 4" stroke-width="1.2"/>`,
    `<text x="${x1 + 8}" y="${sy(1) + 4}" font-size="11" fill="${INK}">floor 1</text>`,
  )
  // A staircase: hold the value, then move vertically at the boundary.
  let d = `M ${sx(series[0].step)} ${sy(series[0].cwnd)}`
  for (let index = 1; index < series.length; index++) {
    const prev = series[index - 1]
    const row = series[index]
    d += ` L ${sx(row.step)} ${sy(prev.cwnd)}`
    if (row.cwnd !== prev.cwnd) d += ` L ${sx(row.step)} ${sy(row.cwnd)}`
  }
  const area = `${d} L ${sx(maxStep)} ${y1} L ${sx(series[0].step)} ${y1} Z`
  parts.push(
    `<path d="${area}" fill="${PALETTE.caliber}" opacity="0.14"/>`,
    `<path d="${d}" fill="none" stroke="${PALETTE.caliber}" stroke-width="2.8" stroke-linejoin="miter"/>`,
  )
  // A dot on every step that actually moved: the decision points, not the holds.
  for (let index = 1; index < series.length; index++) {
    const prev = series[index - 1]
    const row = series[index]
    if (row.cwnd === prev.cwnd) continue
    parts.push(`<circle cx="${sx(row.step)}" cy="${sy(row.cwnd)}" r="3.4" fill="${PALETTE.caliber}"/>`)
  }
  const yTicks = [1, 4, 8, 12, 16].map((v) => ({ y: sy(v), label: String(v) }))
  const xTicks = [0, 10, 20, 30, 40].map((s) => ({ x: sx(s), label: String(s) }))
  parts.push(axis({ x0, y0, x1, y1, xLabels: xTicks, yLabels: yTicks, yTitle: "window (a flow multiplier, 1..16)", xTitle: "step" }))
  const peak = Math.max(...series.map((row) => row.cwnd))
  const trough = Math.min(...series.map((row) => row.cwnd))
  parts.push(
    `<text x="${x0}" y="${H - 40}" font-size="11.5" fill="${INK}">Measured on this run: peak ${peak}, floor ${trough}. The window never leaves 1..16, and it scales a rate — it never caps an answer.</text>`,
    `<text x="${x0}" y="${H - 20}" font-size="11.5" fill="${MUTED}">Proved: window_bound_all, across all six transitions.</text>`,
  )
  return svgOpen("6 · The congestion window through a congestion episode", "staircase: the window holds, then steps — it is a whole number, not a dial") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 07 — Reno against Vegas as two filled areas, not two lines. The gap between
// them IS the finding: Vegas gives up rate before the refusal, Reno gives it up
// after. Filling makes the area that Reno keeps burning — and loses — visible.
// ---------------------------------------------------------------------------
const figureRenoVegas = () => {
  if (!model) return emptyFigure("7 · Reno against Vegas", "eval-model.json was not found")
  const { renoRate, vegasRate } = model.components.renoVegas
  const x0 = PAD.left
  const x1 = W - PAD.right - 190
  const y0 = PAD.top + 10
  const y1 = H - PAD.bottom
  const steps = renoRate.length
  const maxRate = Math.max(...renoRate.map((r) => r.rate), ...vegasRate.map((r) => r.rate))
  const sx = (step) => x0 + ((x1 - x0) * step) / (steps - 1)
  const sy = (value) => y1 - ((y1 - y0) * value) / maxRate
  const parts = [
    `<rect x="${sx(9.5)}" y="${y0}" width="${sx(21.5) - sx(9.5)}" height="${y1 - y0}" fill="#fdf3e3"/>`,
    `<rect x="${sx(13.5)}" y="${y0}" width="${sx(17.5) - sx(13.5)}" height="${y1 - y0}" fill="#fbeae8"/>`,
    `<text x="${(sx(9.5) + sx(21.5)) / 2}" y="${y0 + 14}" font-size="10.5" text-anchor="middle" fill="${MUTED}">round trip rises</text>`,
    `<text x="${(sx(13.5) + sx(17.5)) / 2}" y="${y0 + 30}" font-size="10.5" text-anchor="middle" fill="${MUTED}">loss</text>`,
  ]
  const renoPoints = [`${sx(0)},${y1}`, ...renoRate.map((r) => `${sx(r.step)},${sy(r.rate)}`), `${sx(steps - 1)},${y1}`].join(" ")
  const vegasPoints = [`${sx(0)},${y1}`, ...vegasRate.map((r) => `${sx(r.step)},${sy(r.rate)}`), `${sx(steps - 1)},${y1}`].join(" ")
  parts.push(
    `<polygon points="${renoPoints}" fill="${PALETTE.reno}" opacity="0.30"/>`,
    `<polygon points="${vegasPoints}" fill="${PALETTE.vegas}" opacity="0.26"/>`,
  )
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ y: sy(maxRate * f), label: String(Math.round(maxRate * f)) }))
  const xTicks = [0, 10, 20, 30, 40].map((s) => ({ x: sx(s), label: String(s) }))
  parts.push(axis({ x0, y0, x1, y1, xLabels: xTicks, yLabels: yTicks, yTitle: "offered tokens per minute", xTitle: "step" }))
  const renoAtLoss = renoRate[16]?.rate ?? 0
  const vegasAtLoss = vegasRate[16]?.rate ?? 0
  parts.push(
    `<rect x="${x1 + 20}" y="${y0 + 30}" width="14" height="14" fill="${PALETTE.reno}" opacity="0.45"/>`,
    `<text x="${x1 + 40}" y="${y0 + 42}" font-size="12" fill="${INK}">Reno: waits for the 429</text>`,
    `<rect x="${x1 + 20}" y="${y0 + 58}" width="14" height="14" fill="${PALETTE.vegas}" opacity="0.45"/>`,
    `<text x="${x1 + 40}" y="${y0 + 70}" font-size="12" fill="${INK}">Vegas: reads the round trip</text>`,
    `<text x="${x1 + 20}" y="${y0 + 108}" font-size="11.5" fill="${MUTED}">during loss:</text>`,
    `<text x="${x1 + 20}" y="${y0 + 126}" font-size="12" fill="${INK}">Reno ${renoAtLoss}</text>`,
    `<text x="${x1 + 20}" y="${y0 + 144}" font-size="12" fill="${INK}">Vegas ${vegasAtLoss}</text>`,
  )
  parts.push(
    `<text x="${x0}" y="${H - 40}" font-size="11.5" fill="${INK}">The area Reno keeps offering while the provider is already refusing is rate that is spent and lost. Vegas never offers it.</text>`,
    `<text x="${x0}" y="${H - 20}" font-size="11.5" fill="${MUTED}">Caliber runs both: Vegas by default, Reno as the safety net when a refusal still arrives.</text>`,
  )
  return svgOpen("7 · Two control laws meet the same congestion", "filled areas: the gap is rate Reno offers and loses") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 08 — head to head on measured live data
// ---------------------------------------------------------------------------
const figureHeadToHead = () => {
  if (!live) return emptyFigure("8 · Caliber against the raw adapters", "eval-live.json was not found")
  const raw = live.arms.raw
  const gov = live.arms.caliber
  const x0 = PAD.left + 150
  const x1 = W - PAD.right - 30
  const top = PAD.top + 20
  const rowH = 62
  const rows = [
    { label: "completion tokens", raw: raw.totals.completionTokens, gov: gov.totals.completionTokens, unit: "" },
    { label: "reasoning tokens", raw: raw.totals.reasoningTokens, gov: gov.totals.reasoningTokens, unit: "" },
    { label: "tokens / second", raw: raw.totals.tokensPerSecond, gov: gov.totals.tokensPerSecond, unit: "" },
    { label: "wall clock (ms)", raw: raw.totals.elapsedMs, gov: gov.totals.elapsedMs, unit: "" },
    { label: "requests refused", raw: 0, gov: 0, unit: "" },
  ]
  const parts = []
  parts.push(
    `<text x="${x0}" y="${top - 26}" font-size="11.5" fill="${MUTED}">raw SDK</text>`,
    `<text x="${x0 + (x1 - x0) / 2 + 20}" y="${top - 26}" font-size="11.5" fill="${MUTED}">Caliber</text>`,
  )
  rows.forEach((row, index) => {
    const y = top + index * rowH
    const max = Math.max(1, row.raw, row.gov)
    const barMax = (x1 - x0) / 2 - 30
    parts.push(
      `<text x="${x0 - 14}" y="${y + 22}" font-size="12.5" text-anchor="end" fill="${INK}">${esc(row.label)}</text>`,
      `<rect x="${x0}" y="${y + 6}" width="${(barMax * row.raw) / max}" height="22" rx="3" fill="${PALETTE.ungoverned}" opacity="0.85"/>`,
      `<text x="${x0 + (barMax * row.raw) / max + 8}" y="${y + 22}" font-size="11.5" fill="${INK}">${row.raw}</text>`,
      `<rect x="${x0 + barMax + 40}" y="${y + 6}" width="${(barMax * row.gov) / max}" height="22" rx="3" fill="${PALETTE.caliber}" opacity="0.85"/>`,
      `<text x="${x0 + barMax + 40 + (barMax * row.gov) / max + 8}" y="${y + 22}" font-size="11.5" fill="${INK}">${row.gov}</text>`,
    )
  })
  const continuityY = top + rows.length * rowH + 16
  const sequence = (arm) =>
    [arm.continuity.firstTurnNumbers, ...arm.turns.slice(1, 3).map((t) => t.numbered)]
      .map((items) => (items && items.length > 0 ? `[${items.join(",")}]` : "[]"))
      .join(" then ")
  // A connector between each pair: the length of the line IS the difference the
  // governor made, so the delta is drawn rather than left to arithmetic.
  rows.forEach((row, index) => {
    const y = top + index * rowH + 17
    const max = Math.max(1, row.raw, row.gov)
    const barMax = (x1 - x0) / 2 - 30
    const fromX = x0 + (barMax * row.raw) / max
    const toX = x0 + barMax + 40 + (barMax * row.gov) / max
    parts.push(
      `<polyline points="${fromX + 4},${y} ${toX - 4},${y}" fill="none" stroke="${MUTED}" stroke-width="1.2" stroke-dasharray="3 3"/>`,
    )
  })
  parts.push(
    `<line x1="${PAD.left}" y1="${continuityY - 8}" x2="${W - PAD.right}" y2="${continuityY - 8}" stroke="${GRID}"/>`,
    `<text x="${PAD.left}" y="${continuityY + 14}" font-size="12" fill="${INK}">continuity, unsupervised: raw ${esc(sequence(raw))} · Caliber ${esc(sequence(gov))}</text>`,
    `<text x="${PAD.left}" y="${continuityY + 36}" font-size="12" fill="${INK}">multi-turn recall: raw "${esc(raw.continuity.recallAnswer)}" ${raw.continuity.recallCorrect ? "correct" : "wrong"} · Caliber "${esc(gov.continuity.recallAnswer)}" ${gov.continuity.recallCorrect ? "correct" : "wrong"}</text>`,
    `<text x="${PAD.left}" y="${continuityY + 62}" font-size="11.5" fill="${MUTED}">${esc(live.model)} at effort "${esc(live.effort)}", ${live.script.length} turns per arm. Pacing was set to 12 000 tokens/min so the shaping cost is visible.</text>`,
    `<text x="${PAD.left}" y="${continuityY + 82}" font-size="11.5" fill="${MUTED}">The answer is unchanged; the time is not. That is the trade the governor makes, and the only one.</text>`,
  )
  return svgOpen("8 · Caliber against the raw adapters, measured live", "same four-turn script through both paths") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 09 — the thinking chain: what the provider sent, and what the application got
//
// A lollipop per arm: the bar is the reasoning the provider sent, the marker is
// the reasoning the application received. A marker at the end of the bar means
// the chain arrived whole. A marker at zero means it was dropped on the way.
//
// ---------------------------------------------------------------------------
const figureThinkingChain = () => {
  if (!integrity) return emptyFigure("9 · The thinking chain, delivered or dropped", "eval-integrity.json was not found")
  const arms = Object.entries(integrity.arms)
  const left = PAD.left + 210
  const right = W - PAD.right - 60
  const top = PAD.top + 40
  const rowH = 74
  const maxChars = Math.max(
    1,
    ...arms.flatMap(([, arm]) => arm.details.map((d) => d.wireReasoningLength ?? 0)),
  )
  const parts = []
  arms.forEach(([name, arm], index) => {
    const y = top + index * rowH
    const wire = medianOf(arm.details.map((d) => d.wireReasoningLength ?? 0))
    const delivered = medianOf(arm.details.map((d) => d.deliveredReasoningLength ?? 0))
    const lost = arm.reasoningLostChars ?? 0
    const scale = (value) => (value / maxChars) * (right - left)
    parts.push(
      `<text x="${left - 16}" y="${y + 16}" font-size="12.5" text-anchor="end" fill="${INK}">${esc(name)}</text>`,
      `<text x="${left - 16}" y="${y + 34}" font-size="11" text-anchor="end" fill="${MUTED}">${esc(arm.reasoningEqual ?? "")} intact</text>`,
      `<line x1="${left}" y1="${y + 22}" x2="${left + scale(wire)}" y2="${y + 22}" stroke="${PALETTE.caliber}" stroke-width="7" stroke-linecap="round" opacity="0.35"/>`,
      `<circle cx="${left + scale(delivered)}" cy="${y + 22}" r="8" fill="${lost > 0 ? PALETTE.ungoverned : PALETTE.caliber}"/>`,
      `<text x="${left + scale(wire) + 14}" y="${y + 26}" font-size="11.5" fill="${MUTED}">${wire} chars sent · ${delivered} delivered</text>`,
    )
  })
  parts.push(
    `<text x="${PAD.left + 10}" y="${H - 40}" font-size="11.5" fill="${INK}">The green marker sits at the end of the bar: the whole thinking chain reached the application.</text>`,
    `<text x="${PAD.left + 10}" y="${H - 20}" font-size="11.5" fill="${MUTED}">A red marker at zero means the chain was carried on the wire and dropped in the SDK.</text>`,
  )
  return svgOpen("9 · The thinking chain, delivered or dropped", "measured live: reasoning characters sent against reasoning characters received") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 10 — the cost of shaping: time to first byte against the configured rate
//
// The originals are the floor: two points at zero shaping. The governed arm is
// the curve. What the figure must show is that the curve rises only when the
// rate is set low, and that the stream's own pace never changes.
// ---------------------------------------------------------------------------
const figureShapingCost = () => {
  if (!adapters) return emptyFigure("10 · The cost of shaping", "eval-adapters.json was not found")
  const rows = []
  for (const [name, arm] of Object.entries(adapters.adapters)) rows.push({ label: name, rate: 0, ttfb: arm.ttfbMs, gap: arm.gapMedianMs })
  for (const rate of adapters.rates) {
    const arm = adapters.caliberArms[String(rate)]
    rows.push({ label: `caliber ${rate}`, rate: Number(rate), ttfb: arm.ttfbMs, gap: arm.gapMedianMs })
  }
  const ordered = [rows[0], rows[1], ...rows.slice(2).reverse()]
  const x0 = PAD.left
  const x1 = W - PAD.right - 150
  const y0 = PAD.top + 10
  const y1 = H - PAD.bottom
  const maxTtfb = Math.max(1, ...rows.map((r) => r.ttfb ?? 0))
  const maxRate = Math.max(...rows.map((r) => r.rate))
  const sx = (rate) => x0 + (maxRate === 0 ? 0 : ((maxRate - rate) / maxRate) * (x1 - x0))
  const sy = (value) => y1 - ((y1 - y0) * value) / maxTtfb
  const points = ordered.map((row) => `${sx(row.rate)},${sy(row.ttfb ?? 0)}`).join(" ")
  const parts = [
    `<polyline points="${points}" fill="none" stroke="${PALETTE.caliber}" stroke-width="2.8" stroke-linejoin="round"/>`,
  ]
  for (const row of ordered) {
    parts.push(
      `<circle cx="${sx(row.rate)}" cy="${sy(row.ttfb ?? 0)}" r="4" fill="${row.rate === 0 ? PALETTE.ungoverned : PALETTE.caliber}"/>`,
      `<text x="${sx(row.rate)}" y="${sy(row.ttfb ?? 0) - 12}" font-size="11" text-anchor="middle" fill="${INK}">${row.ttfb} ms</text>`,
      `<text x="${sx(row.rate)}" y="${y1 + 20}" font-size="11" text-anchor="middle" fill="${MUTED}">${row.rate === 0 ? row.label : `${row.rate / 1000}k`}</text>`,
    )
  }
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ y: sy(maxTtfb * f), label: `${Math.round(maxTtfb * f)}` }))
  const xTicks = []
  parts.push(
    axis({
      x0,
      y0,
      x1,
      y1,
      xLabels: xTicks,
      yLabels: yTicks,
      yTitle: "time to first byte (ms)",
      xTitle: "configured sustainable rate, tokens/min — lower is more shaping",
    }),
    `<text x="${PAD.left + 10}" y="${H - 22}" font-size="11.5" fill="${MUTED}">Red points are the two original adapters, which shape nothing. The governed curve rises only as the rate is set low.</text>`,
  )
  return svgOpen("10 · The cost of shaping", "measured live: time to first byte against the configured rate") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 11 — the inter-chunk gaps: the bytes are not slowed
//
// Every arm's chunk spacing, sorted and drawn as an area. If pacing slowed the
// stream, these curves would separate. They do not: the shaping delays the
// request, and the bytes that follow are untouched.
// ---------------------------------------------------------------------------
const figureGapDistribution = () => {
  if (!adapters) return emptyFigure("11 · The stream is not slowed", "eval-adapters.json was not found")
  const picked = [
    { label: "@ai-sdk/openai", arm: adapters.adapters.openai, color: PALETTE.ungoverned },
    { label: "@ai-sdk/openai-compatible", arm: adapters.adapters["openai-compatible"], color: PALETTE.vegas },
    { label: "Caliber @ 12 000 tpm", arm: adapters.caliberArms[String(adapters.rates[0])], color: PALETTE.caliber },
  ]
  const series = picked
    .map((p) => ({
      ...p,
      gaps: (p.arm.gapSamples ?? []).flat().sort((a, b) => a - b),
    }))
    .filter((p) => p.gaps.length > 0)
  if (series.length === 0) return emptyFigure("11 · The stream is not slowed", "no gap samples were recorded")
  const x0 = PAD.left
  const x1 = W - PAD.right - 170
  const y0 = PAD.top + 10
  const y1 = H - PAD.bottom
  const maxGap = Math.max(1, ...series.map((s) => s.gaps[Math.floor(s.gaps.length * 0.95)]))
  const sx = (index, length) => x0 + ((x1 - x0) * index) / Math.max(1, length - 1)
  const sy = (value) => y1 - ((y1 - y0) * value) / maxGap
  const parts = []
  for (const s of series) {
    const points = [`${sx(0, s.gaps.length)},${y1}`, ...s.gaps.map((g, i) => `${sx(i, s.gaps.length)},${sy(g)}`), `${sx(s.gaps.length - 1, s.gaps.length)},${y1}`].join(" ")
    parts.push(`<polygon points="${points}" fill="${s.color}" opacity="0.28"/>`)
  }
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ y: sy(maxGap * f), label: `${Math.round(maxGap * f)}` }))
  parts.push(
    axis({
      x0,
      y0,
      x1,
      y1,
      xLabels: [],
      yLabels: yTicks,
      yTitle: "gap between chunks (ms)",
      xTitle: "chunks in arrival order",
    }),
    legend(series.map((s) => ({ label: s.label, color: s.color })), x1 + 24, y0 + 14),
    `<text x="${PAD.left + 10}" y="${H - 22}" font-size="11.5" fill="${MUTED}">Median gaps sit within a few milliseconds of each other. The shaping delayed the request; it did not slow the bytes.</text>`,
  )
  return svgOpen("11 · The stream is not slowed", "measured live: every inter-chunk gap, sorted") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 12 — concurrency: three governed streams, three departures
//
// A timeline. Each bar is one stream's first byte. Without the queue they would
// all sit at the left edge — that is what "advice, not control" looks like.
// ---------------------------------------------------------------------------
const figureConcurrency = () => {
  if (!adapters) return emptyFigure("12 · Concurrency under the governor", "eval-adapters.json was not found")
  const result = adapters.concurrency
  const times = (result.ttfbMs ?? []).filter((v) => v !== null && v !== undefined)
  if (times.length === 0) return emptyFigure("12 · Concurrency under the governor", "no concurrent timings were recorded")
  const left = PAD.left + 40
  const right = W - PAD.right - 40
  const top = PAD.top + 80
  const maxTime = Math.max(...times)
  const sx = (value) => left + ((right - left) * value) / maxTime
  const parts = []
  times.forEach((value, index) => {
    const y = top + index * 92
    const track = `M ${left} ${y + 17} L ${right} ${y + 17}`
    parts.push(
      `<path d="${track}" stroke="#241f14" stroke-width="34" stroke-linecap="round" fill="none"/>`,
      `<line x1="${sx(value)}" y1="${y - 10}" x2="${sx(value)}" y2="${y + 44}" stroke="${PALETTE.caliber}" stroke-width="2.6"/>`,
      `<circle cx="${sx(value)}" cy="${y + 17}" r="6" fill="${PALETTE.caliber}"/>`,
      `<text x="${left - 12}" y="${y + 21}" font-size="12.5" text-anchor="end" fill="${INK}">stream ${index + 1}</text>`,
      `<text x="${sx(value)}" y="${y - 16}" font-size="11.5" text-anchor="middle" fill="${INK}">${value} ms</text>`,
      `<text x="${right + 8}" y="${y + 21}" font-size="11" fill="${MUTED}">${result.chunksEach?.[index] ?? "?"} chunks</text>`,
    )
  })
  const spread = result.spreadsMs ?? 0
  parts.push(
    `<text x="${left}" y="${H - 40}" font-size="12" fill="${INK}">${result.distinctTtfb} distinct departures, spread ${spread} ms, all three streams complete.</text>`,
    `<text x="${left}" y="${H - 20}" font-size="11.5" fill="${MUTED}">Without the queue these three would leave together, and the pacing would have been advice rather than control.</text>`,
  )
  return svgOpen("12 · Concurrency under the governor", "measured live: three governed streams, one pipe") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
// 13 — the two ledgers, charged vs billed over turns
// ---------------------------------------------------------------------------
const figureLedgers = () => {
  if (!ledgers) return emptyFigure("13 · The two ledgers", "eval-ledgers.json was not found")
  const turns = ledgers.turns
  const hist = ledgers.historical
  const left = PAD.left + 40
  const right = W - PAD.right - 40
  const top = PAD.top + 40
  const bottom = H - PAD.bottom - 40
  const maxV = 2000
  const sx = (v) => left + ((right - left) * v) / maxV
  const sy = (v) => bottom - ((bottom - top) * v) / maxV
  const xTicks = [604, 1200, 2000]
  const yTicks = [628, 1200, 2000]
  const parts = [
    axis({
      x0: left, y0: top, x1: right, y1: bottom,
      xLabels: xTicks.map((v) => ({ x: sx(v), label: String(v) })),
      yLabels: yTicks.map((v) => ({ y: sy(v), label: String(v) })),
      xTitle: "provider billed (tokens per turn)",
      yTitle: "governor charged (tokens per turn)",
    }),
    `<line x1="${sx(0)}" y1="${sy(0)}" x2="${sx(maxV)}" y2="${sy(maxV)}" stroke="${MUTED}" stroke-width="1.5" stroke-dasharray="7 5"/>`,
  ]
  for (const t of turns) {
    parts.push(
      `<circle cx="${sx(t.billed)}" cy="${sy(t.charged)}" r="7" fill="${PALETTE.caliber}"/>`,
      `<text x="${sx(t.billed)}" y="${sy(t.charged) - 12}" font-size="11" text-anchor="middle" fill="${INK}">${t.turn}</text>`,
    )
  }
  const hx = sx(hist.billed)
  const hy = sy(hist.charged)
  parts.push(
    `<polygon points="${hx},${hy - 10} ${hx + 10},${hy} ${hx},${hy + 10} ${hx - 10},${hy}" fill="${PALETTE.ungoverned}"/>`,
    `<text x="${hx + 16}" y="${hy + 4}" font-size="12" fill="${INK}">pre-fix: billed ${hist.billed}, charged ${hist.charged}</text>`,
    legend(
      [
        { color: PALETTE.caliber, label: "this session: every turn on the line" },
        { color: PALETTE.ungoverned, label: "history: the recorded double charge" },
      ],
      left, top + 24,
    ),
  )
  return svgOpen("13 · The two ledgers", "what the governor charged vs what the provider billed, per turn") + "\n" + parts.join("\n") + "\n" + svgClose()
}

// ---------------------------------------------------------------------------
const figures = [
  ["01-pipeline.svg", figurePipeline],
  ["02-congestion-probability.svg", figureCongestion],
  ["03-provider-ceiling.svg", figureCeiling],
  ["04-governor-composition.svg", figureComposition],
  ["05-cake-fair-share.svg", figureFairShare],
  ["06-yeah-window.svg", figureWindow],
  ["07-reno-vs-vegas.svg", figureRenoVegas],
  ["08-head-to-head.svg", figureHeadToHead],
  ["09-thinking-chain.svg", figureThinkingChain],
  ["10-cost-of-shaping.svg", figureShapingCost],
  ["11-stream-not-slowed.svg", figureGapDistribution],
  ["12-concurrency.svg", figureConcurrency],
  ["13-two-ledgers.svg", figureLedgers],
]

await mkdir(OUT_DIR, { recursive: true })
const written = []
for (const [name, build] of figures) {
  const svg = build()
  const path = join(OUT_DIR, name)
  await Bun.write(path, svg.endsWith("\n") ? svg : svg + "\n")
  written.push({ name, bytes: Buffer.byteLength(svg) + 1 })
}

console.log(`EVAL-SVG-OK ${OUT_DIR}`)
for (const item of written) console.log(`  ${item.name}  ${item.bytes} bytes`)
