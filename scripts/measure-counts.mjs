// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Measure the counts this tree prints, from the suites themselves.
//
// The suites are the single source: this runs `bun test` in each driver,
// parses the summary each suite prints, and either reports the measured
// counts (default), rewrites every present-tense surface that prints them
// (--write), or fails loudly when a printed count disagrees (--check, the
// CI drift gate). A red suite aborts: a count is only printable for a
// green tree.
//
// Present-tense surfaces only. Dated measurement records (the parity
// ledger, eval JSONs and SVGs) are history and are never rewritten here.
//
//   node scripts/measure-counts.mjs           print the measured counts
//   node scripts/measure-counts.mjs --write   rewrite the printed counts
//   node scripts/measure-counts.mjs --check   exit 1 on any drift
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const mode = process.argv[2] ?? "--print"
if (!["--print", "--write", "--check"].includes(mode)) {
  console.error(`usage: node scripts/measure-counts.mjs [--print|--write|--check]`)
  process.exit(2)
}

const runSuite = (dir) => {
  const r = spawnSync("bun", ["test"], {
    cwd: join(REPO, dir),
    encoding: "utf8",
    timeout: 300_000,
  })
  const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
  const pass = out.match(/(\d+) pass/)
  const fail = out.match(/(\d+) fail/)
  const files = out.match(/Ran \d+ tests across (\d+) files/)
  if (r.status !== 0 || !pass || !fail || !files || Number(fail[1]) !== 0) {
    console.error(`suite not green in ${dir} (exit ${r.status}); counts are not printable`)
    console.error(out.split("\n").slice(-12).join("\n"))
    process.exit(1)
  }
  return { pass: pass[1], files: files[1] }
}

const countLines = (file, needle) =>
  readFileSync(join(REPO, file), "utf8").split("\n").filter((l) => l.includes(needle)).length

const user = runSuite("Caliber-User-SDK")
const provider = runSuite("Caliber-Provider-SDK")
const prints = String(
  countLines("Caliber-Provider-SDK/proofs/AxiomAudit.lean", "#print axioms"),
)
const lakefile = readFileSync(
  join(REPO, "Caliber-Provider-SDK/proofs/lakefile.toml"),
  "utf8",
)
const roots = String((lakefile.match(/roots = \[([^\]]+)\]/)?.[1].match(/"/g) ?? []).length / 2)
const today = new Date().toISOString().slice(0, 10)

const measured = { user, provider, prints, roots, date: today }
console.log(
  `measured ${today}: user ${user.pass} pass / 0 fail, ${user.files} files; ` +
    `provider ${provider.pass} pass / 0 fail, ${provider.files} files; ` +
    `proofs ${prints} prints over ${roots} roots`,
)
if (mode === "--print") process.exit(0)

// Replacement rules. Each rule names its pattern and the measured text it
// must carry; a rule that finds nothing in a file it claims is an error,
// so a surface that moves house fails loudly instead of drifting silently.
const rule = (name, pattern, to) => ({ name, pattern, to })
const passingTable = (s) =>
  rule("measured-table", new RegExp(`\\*\\*\\d+ passing, 0 failing\\*\\*, ${s.files} files`, "g"),
    `**${s.pass} passing, 0 failing**, ${s.files} files`)
const passingOver = (s) =>
  rule("measured-line", /\d+ passing over \d+ suites/g, `${s.pass} passing over ${s.files} suites`)

const noobGuides = readdirSync(join(REPO, "docs"))
  .filter((n) => n.startsWith("README-Noob") && n.endsWith(".md"))
  .map((n) => `docs/${n}`)
  .sort()

const surfaces = [
  {
    file: "README.md",
    rules: [
      rule("tests-badge", /tests-\d+_passing/g, `tests-${user.pass}_passing`),
      rule("proofs-badge", /proofs-\d+_prints_\d+_roots/g, `proofs-${prints}_prints_${roots}_roots`),
      passingTable(user),
      passingTable(provider),
      rule("prints-over-roots", /\d+ prints over \d+ roots/g, `${prints} prints over ${roots} roots`),
      rule("measured-heading", /## 📏 Measured, .+/, `## 📏 Measured, ${today}`),
      rule("receipt-date", /\([^)]*R-4\)/g, `(receipt ${today}, R-4)`),
      rule("last-measured", /Last measured [^:]+:/g, `Last measured ${today}:`),
    ],
  },
  { file: "Caliber-User-SDK/README.md", rules: [passingOver(user)] },
  { file: "Caliber-Provider-SDK/README.md", rules: [passingOver(provider)] },
  {
    file: "Caliber-User-SDK/INSTALL.md",
    rules: [
      rule("suite-files", /runs the \d+ suites/g, `runs the ${user.files} suites`),
      rule("pass-fail", /\d+ pass \/ 0 fail/g, `${user.pass} pass / 0 fail`),
    ],
  },
  {
    file: "Caliber-User-SDK/AI-INSTALL.md",
    rules: [
      rule("pass-fail", /\d+ pass \/ 0 fail/g, `${user.pass} pass / 0 fail`),
      rule("disagrees", /disagrees with \d+\/0/g, `disagrees with ${user.pass}/0`),
    ],
  },
  {
    file: "docs/the-two-drivers.md",
    rules: [
      rule("measured-date", /Measured on \d{4}-\d{2}-\d{2}/g, `Measured on ${today}`),
      rule("adapter-suites", /Adapter driver's suites: \d+ passing, 0 failing, across \d+ files/g,
        `Adapter driver's suites: ${user.pass} passing, 0 failing, across ${user.files} files`),
      rule("provider-suites", /Provider driver's suites: \d+ passing, 0 failing, across \d+ files/g,
        `Provider driver's suites: ${provider.pass} passing, 0 failing, across ${provider.files} files`),
      rule("proofs-measured", /was last measured \d{4}-\d{2}-\d{2} at \d+ prints over \d+ roots/g,
        `was last measured ${today} at ${prints} prints over ${roots} roots`),
    ],
  },
  {
    file: "media/dedica.svg",
    rules: [
      rule("suites-green", /\d+ \+ \d+ suites green/g, `${user.pass} + ${provider.pass} suites green`),
      rule("prints-roots-sorry", /\d+ prints · \d+ roots · 0 sorry/g, `${prints} prints · ${roots} roots · 0 sorry`),
    ],
  },
  ...noobGuides.map((file) => ({ file, orderedPassFail: true })),
]

let drifted = []
for (const surface of surfaces) {
  const path = join(REPO, surface.file)
  if (!existsSync(path)) {
    console.error(`missing surface: ${surface.file}`)
    process.exit(1)
  }
  let text = readFileSync(path, "utf8")
  const before = text
  if (surface.orderedPassFail) {
    // Each guide states the user expectation first, the provider second.
    const expected = [`${user.pass} pass / 0 fail`, `${provider.pass} pass / 0 fail`]
    let i = 0
    text = text.replace(/\d+ pass \/ 0 fail/g, (m) => expected[i++] ?? m)
    if (i !== 2) {
      console.error(`${surface.file}: expected exactly 2 pass/fail lines, found ${i}`)
      process.exit(1)
    }
    // The translated proof lines state the same two numbers in 21 syntaxes;
    // a blind rewrite would break them, so they are verified, not rewritten:
    // the line that points at proofs/METHOD.md must carry both measured
    // numbers or this fails loudly for a human to re-translate.
    const proofPara =
      text.split(/\n\s*\n/).find((p) => p.includes("proofs/METHOD.md") && /\d{3}/.test(p)) ?? ""
    if (!new RegExp(`(^|\\D)${prints}(\\D|$)`).test(proofPara) ||
        !new RegExp(`(^|\\D)${roots}(\\D|$)`).test(proofPara)) {
      console.error(
        `${surface.file}: proof line does not carry measured ${prints} prints / ${roots} roots; ` +
          `update the translation by hand`,
      )
      process.exit(1)
    }
  } else {
    for (const r of surface.rules) {
      const found = text.match(r.pattern)
      if (!found) {
        console.error(`${surface.file}: rule ${r.name} matched nothing; the surface moved`)
        process.exit(1)
      }
      text = text.replace(r.pattern, r.to)
    }
  }
  if (text !== before) {
    drifted.push(surface.file)
    if (mode === "--write") writeFileSync(path, text)
  }
}

if (drifted.length === 0) {
  console.log("every printed count matches the measured suites")
} else if (mode === "--write") {
  console.log(`rewrote counts in ${drifted.length} files:\n  ${drifted.join("\n  ")}`)
} else {
  console.error(`printed counts drift from the measured suites in ${drifted.length} files:`)
  for (const f of drifted) console.error(`  ${f}`)
  console.error("run: node scripts/measure-counts.mjs --write")
  process.exit(1)
}
