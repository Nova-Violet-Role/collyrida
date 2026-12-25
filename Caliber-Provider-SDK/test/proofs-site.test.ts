// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

// The proof site lives in this tree.
//
// Until 2026-12-25 `proofs/` was a byte-mirror of an out-of-tree site
// (D:/OPENCODE-SRC/lean-cover) and this suite compared the two, so the
// provider suite could only go green on the development machine. The
// 1.0.2 formalisation is written in-tree — fragment by fragment from the
// TypeScript, starting with YeahWindow.lean — so `proofs/` is the site:
// it builds here, its receipt is AxiomAudit.lean, and nothing outside
// this repository is consulted.
//
// What stays checked, because it caught real defects before: the site is
// internally consistent. Every lakefile root is a file that exists, every
// module the audit imports exists, and the audit imports every root, so
// no root can sit outside the axiom receipt.

const SITE = join(import.meta.dir, "..", "proofs")

const leanFiles = (dir: string): string[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith(".lean"))
    .sort()

const imports = (text: string): string[] =>
  [...text.matchAll(/^public import\s+(\S+)/gm)].map((m) => m[1]!)

const roots = (text: string): string[] => {
  const match = text.match(/roots\s*=\s*\[([\s\S]*?)\]/)
  return match ? [...match[1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!) : []
}

describe("the proof site is in this tree", () => {
  test("it carries the toolchain and the method it is reproduced with", () => {
    expect(existsSync(join(SITE, "lean-toolchain"))).toBe(true)
    expect(existsSync(join(SITE, "lakefile.toml"))).toBe(true)
    expect(existsSync(join(SITE, "METHOD.md"))).toBe(true)
    expect(existsSync(join(SITE, "AxiomAudit.lean"))).toBe(true)
  })

  test("no file names an out-of-tree proof site", () => {
    const offenders = leanFiles(SITE).filter((name) =>
      readFileSync(join(SITE, name), "utf8").includes("OPENCODE-SRC"),
    )
    expect(offenders).toEqual([])
  })
})

describe("the site is internally consistent", () => {
  const audit = readFileSync(join(SITE, "AxiomAudit.lean"), "utf8")
  const lake = readFileSync(join(SITE, "lakefile.toml"), "utf8")
  const present = new Set(leanFiles(SITE).map((name) => name.replace(/\.lean$/, "")))

  test("every module the audit imports is a file in the site", () => {
    expect(imports(audit).filter((name) => !present.has(name))).toEqual([])
  })

  test("every build root is a file in the site", () => {
    expect(roots(lake).filter((name) => !present.has(name))).toEqual([])
  })

  test("the audit imports every build root, so no root is left unreceipted", () => {
    const audited = new Set(imports(audit))
    expect(roots(lake).filter((name) => !audited.has(name))).toEqual([])
  })

  test("every print in the audit names a module the site carries", () => {
    const printed = [...audit.matchAll(/^#print axioms ([A-Za-z0-9_]+)\./gm)].map((m) => m[1]!)
    expect(printed.filter((name) => !present.has(name))).toEqual([])
  })

  test("the consistency check can fail", () => {
    // The control: the same logic over a module list missing Precedence and
    // Expander must report both. An alarm nobody has tripped is not an alarm.
    const withoutThem = new Set([...present].filter((n) => n !== "Precedence" && n !== "Expander"))
    const missing = imports(audit).filter((name) => !withoutThem.has(name))
    expect(missing).toContain("Precedence")
    expect(missing).toContain("Expander")
  })
})
