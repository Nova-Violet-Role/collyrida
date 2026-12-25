// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Does the axiom receipt cover every root the proof site actually builds?
//
// `lake env lean AxiomAudit.lean` exits 0 whether or not a module is in it: the
// receipt proves what it was told to prove. So a cover file added as a build root
// but never imported into the audit leaves its theorems unreceipted, and the run
// stays green. That is exactly how `CaliberFlow`, `Precedence` and `Expander` sat
// outside the receipt while the locks passed.
//
// This reads the two files and names any root with no import. It is the check
// that turns "the receipt is clean" into "the receipt is complete".
//
//   node scripts/check-receipt-coverage.mjs [lakefile.toml] [AxiomAudit.lean]
import { readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const PROOF_SITE = resolve(here, "..", "..", "lean-cover")

const lakefile = process.argv[2] ?? join(PROOF_SITE, "lakefile.toml")
const audit = process.argv[3] ?? join(PROOF_SITE, "AxiomAudit.lean")

/** The roots the `Cover` target builds. */
export function coverRoots(lakefileText) {
  // The roots array is written across lines inside the [[lean_lib]] table, so
  // the match runs to the closing bracket rather than to the end of a line.
  const match = lakefileText.match(/roots\s*=\s*\[([\s\S]*?)\]/)
  if (!match) return []
  return [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
}

/** The modules the axiom audit imports. */
export function auditImports(auditText) {
  return [...auditText.matchAll(/^public import\s+(\S+)/gm)].map((m) => m[1])
}

/** Roots with no receipt, in lakefile order. */
export function uncovered(lakefileText, auditText) {
  const imports = new Set(auditImports(auditText))
  return coverRoots(lakefileText).filter((root) => !imports.has(root))
}

/** Imports that name no root: a receipt for something the build does not cover. */
export function orphans(lakefileText, auditText) {
  const roots = new Set(coverRoots(lakefileText))
  return auditImports(auditText).filter((name) => !roots.has(name))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lake = readFileSync(lakefile, "utf8")
  const aud = readFileSync(audit, "utf8")
  const roots = coverRoots(lake)
  const missing = uncovered(lake, aud)
  const extra = orphans(lake, aud)

  if (roots.length === 0) {
    console.log(`RECEIPT-COVERAGE-FAIL no roots found in ${lakefile}`)
    process.exit(1)
  }
  for (const root of missing) console.log(`UNCOVERED ${root}`)
  for (const name of extra) console.log(`ORPHAN ${name} (no such build root)`)

  if (missing.length === 0 && extra.length === 0) {
    console.log(`RECEIPT-COVERAGE-OK ${roots.length} roots, every one audited`)
    process.exit(0)
  }
  console.log(`RECEIPT-COVERAGE-FAIL ${missing.length} uncovered, ${extra.length} orphaned`)
  process.exit(1)
}
