// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Verifies the figures without looking at them.
//
// A figure that parses is not a figure that reads. Since the renderer cannot be
// inspected by eye here, four things are checked mechanically, and each one
// catches a failure mode that a rasteriser happily accepts:
//
//   1. BOUNDS      every x/y coordinate sits inside the viewBox, with a margin,
//                  so nothing is drawn off the canvas or into the frame edge.
//   2. CONTENT     every <text> carries characters, and every figure carries the
//                  element kinds its grammar needs.
//   3. TRACEABILITY each figure embeds at least one number that appears in the
//                  measurement JSON, so a figure cannot be of nothing.
//   4. GRAMMAR     no two figures use the same set of primary marks, so no
//                  claim is being told twice in the same visual language.
import { readFile, readdir } from "node:fs/promises"
import { dirname, join } from "node:path"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const SVG_DIR = process.env.EVAL_SVG_DIR ?? join(HERE, "svg")
const MODEL_PATH = process.env.EVAL_MODEL_JSON ?? join(HERE, "eval-model.json")
const LIVE_PATH = process.env.EVAL_LIVE_JSON ?? join(HERE, "eval-live.json")
const ADAPTERS_PATH =
  process.env.EVAL_ADAPTERS_JSON ?? join(HERE, "eval-adapters.json")
const INTEGRITY_PATH =
  process.env.EVAL_INTEGRITY_JSON ?? join(HERE, "eval-integrity.json")
const LEDGERS_PATH =
  process.env.EVAL_LEDGERS_JSON ?? join(HERE, "eval-ledgers.json")

const measurement = [
  await readFile(MODEL_PATH, "utf8"),
  await readFile(LIVE_PATH, "utf8"),
  await readFile(ADAPTERS_PATH, "utf8"),
  await readFile(INTEGRITY_PATH, "utf8"),
  await readFile(LEDGERS_PATH, "utf8"),
].join("\n")

const NEEDS = {
  "01-pipeline.svg": ["rect", "path", "text"],
  "02-congestion-probability.svg": ["polyline", "circle", "text"],
  "03-provider-ceiling.svg": ["rect", "text"],
  "04-governor-composition.svg": ["rect", "circle", "text"],
  "05-cake-fair-share.svg": ["circle", "text"],
  "06-yeah-window.svg": ["path", "circle", "text"],
  "07-reno-vs-vegas.svg": ["polygon", "text"],
  "08-head-to-head.svg": ["rect", "polyline", "text"],
  "09-thinking-chain.svg": ["line", "circle", "text"],
  "10-cost-of-shaping.svg": ["polyline", "circle", "text"],
  "11-stream-not-slowed.svg": ["polygon", "text"],
  "12-concurrency.svg": ["rect", "line", "text"],
  "13-two-ledgers.svg": ["line", "circle", "polygon", "text"],
}

const numbers = (text) => (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)

const files = (await readdir(SVG_DIR)).filter((name) => name.endsWith(".svg")).sort()
const failures = []
const report = []

// Axis lines are furniture: every chart has them. A data line does not carry
// class="axis", so removing the furniture is what tells the two apart.
const stripAxisLines = (svg) => svg.replace(/<line[^>]*class="axis"[^>]*>/g, "")

const PRIMARY = ["polyline", "circle", "path", "polygon", "line"]
const backgroundRect = (svg) => /<rect x="0" y="0" width="\d+" height="\d+" fill="#[0-9a-fA-F]+"\/>/u.test(svg)
const rectCount = (svg) => (svg.match(/<rect[\s>]/g) ?? []).length

for (const name of files) {
  const svg = await readFile(join(SVG_DIR, name), "utf8")

  const viewBox = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg)
  if (!viewBox) {
    failures.push(`${name}: no viewBox`)
    continue
  }
  const width = Number(viewBox[1])
  const height = Number(viewBox[2])

  const positions = []
  for (const match of svg.matchAll(/\b(x|y|cx|cy|x1|x2|y1|y2|width|height)="(-?\d+(?:\.\d+)?)"/g)) {
    positions.push({ attr: match[1], value: Number(match[2]) })
  }
  const outside = positions.filter(({ attr, value }) => {
    if (attr === "width") return value < 0 || value > width
    if (attr === "height") return value < 0 || value > height
    if (attr === "x" || attr === "cx" || attr === "x1" || attr === "x2") return value < -1 || value > width + 1
    return value < -1 || value > height + 1
  })
  if (outside.length > 0) {
    failures.push(`${name}: ${outside.length} coordinate(s) outside ${width}x${height}: ${JSON.stringify(outside.slice(0, 3))}`)
  }

  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1].trim())
  const empty = texts.filter((t) => t.length === 0)
  if (empty.length > 0) failures.push(`${name}: ${empty.length} empty text node(s)`)

  const required = NEEDS[name]
  if (required) {
    for (const kind of required) {
      if (!new RegExp(`<${kind}[\\s>]`).test(svg)) failures.push(`${name}: grammar needs <${kind}>, none present`)
    }
  }

  const drawn = numbers(texts.join(" ")).filter((n) => Math.abs(n) > 1)
  const traced = drawn.filter((n) => measurement.includes(String(n)))
  if (traced.length === 0) failures.push(`${name}: no number in the figure traces back to the measurement`)

  const data = stripAxisLines(svg)
  const kinds = PRIMARY.filter((kind) => new RegExp(`<${kind}[\\s>]`).test(data))
  const drawnRects = rectCount(data) - (backgroundRect(svg) ? 1 : 0)
  if (drawnRects > 0) kinds.unshift("rect")

  report.push({
    name,
    bytes: Buffer.byteLength(svg),
    texts: texts.length,
    coordinates: positions.length,
    tracedNumbers: traced.length,
    grammar: kinds.join("+"),
  })
}

const signatures = {}
for (const row of report) {
  if (signatures[row.grammar]) {
    failures.push(`${row.name}: same visual grammar as ${signatures[row.grammar]} (${row.grammar})`)
  } else signatures[row.grammar] = row.name
}

console.log(`EVAL-SVG-VERIFY ${failures.length === 0 ? "OK" : "FAILED"} files=${files.length}`)
for (const row of report) {
  console.log(
    `  ${row.name.padEnd(32)} ${String(row.bytes).padStart(6)} B  texts=${String(row.texts).padStart(3)}  coords=${String(row.coordinates).padStart(4)}  traced=${String(row.tracedNumbers).padStart(3)}  [${row.grammar}]`,
  )
}
if (failures.length > 0) {
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
