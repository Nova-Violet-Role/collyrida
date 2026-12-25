// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

// The mirror must be the proof site, byte for byte.
//
// ROADMAP.md calls `proofs/` "the mirror, hash-verified, never a build site", and
// until this file existed nothing verified it: there was no manifest and no
// comparison, so the word described an intention. Measured when this file was
// written, `CaliberGovernor.lean` had already drifted — the mirror was missing
// `@[expose]` on `share`, the Lean 4.36 fix that lets another module use the
// definition's body.
//
// The claim checked here is the honest one: every file the mirror carries is
// byte-identical to the site's copy of that name. The mirror is a SUBSET, so a
// site file absent from the mirror is not a failure; a mirror file that differs,
// or that the site does not have, is.

const SITE = process.env.CALIBER_PROOF_SITE ?? "D:/OPENCODE-SRC/lean-cover"
const MIRROR = join(import.meta.dir, "..", "proofs")

const sha256 = (file: string): string => createHash("sha256").update(readFileSync(file)).digest("hex")

const leanFiles = (dir: string): string[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith(".lean"))
    .sort()

describe("the proofs mirror is the proof site", () => {
  test("both trees exist", () => {
    expect(existsSync(SITE)).toBe(true)
    expect(existsSync(MIRROR)).toBe(true)
  })

  test("every mirrored file exists in the proof site", () => {
    const site = new Set(leanFiles(SITE))
    expect(leanFiles(MIRROR).filter((name) => !site.has(name))).toEqual([])
  })

  test("every mirrored file is byte-identical to the site's", () => {
    const differing = leanFiles(MIRROR).filter((name) => {
      const sitePath = join(SITE, name)
      if (!existsSync(sitePath)) return true
      return sha256(join(MIRROR, name)) !== sha256(sitePath)
    })
    expect(differing).toEqual([])
  })

  test("the mirror is never a build site", () => {
    // A `.lake` here means the proofs were built in the copy, and a build in a
    // copy is how a copy starts disagreeing with its source. Measured once: the
    // editor's language server fetched a whole second Mathlib into this
    // directory because a mirror file was open, which is exactly the state this
    // refuses. Its contents are git-ignored, so a build here can never be
    // committed; the assertion is what makes the local state visible.
    expect(existsSync(join(MIRROR, ".lake"))).toBe(false)
  })

  test("the mirror carries the toolchain and the method it is reproduced with", () => {
    expect(existsSync(join(MIRROR, "lean-toolchain"))).toBe(true)
    expect(existsSync(join(MIRROR, "lakefile.toml"))).toBe(true)
    expect(existsSync(join(MIRROR, "METHOD.md"))).toBe(true)
  })
})

// A mirror that imports or roots a module it does not carry cannot be built, so
// it cannot reproduce anything. Copying the site's AxiomAudit into the mirror
// introduced exactly that: it imported `Precedence` and `Expander` before the
// mirror held them. This is the check that would have caught it.

const imports = (text: string): string[] =>
  [...text.matchAll(/^public import\s+(\S+)/gm)].map((m) => m[1]!)

const roots = (text: string): string[] => {
  const match = text.match(/roots\s*=\s*\[([\s\S]*?)\]/)
  return match ? [...match[1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!) : []
}

describe("the mirror is internally consistent", () => {
  const audit = readFileSync(join(MIRROR, "AxiomAudit.lean"), "utf8")
  const lake = readFileSync(join(MIRROR, "lakefile.toml"), "utf8")
  const present = new Set(leanFiles(MIRROR).map((name) => name.replace(/\.lean$/, "")))

  test("every module the audit imports is a file in the mirror", () => {
    expect(imports(audit).filter((name) => !present.has(name))).toEqual([])
  })

  test("every build root is a file in the mirror", () => {
    expect(roots(lake).filter((name) => !present.has(name))).toEqual([])
  })

  test("the audit imports every build root, so no root is left unreceipted", () => {
    const audited = new Set(imports(audit))
    expect(roots(lake).filter((name) => !audited.has(name))).toEqual([])
  })

  test("mirror lakefile roots match the proof site roots (RR-23)", () => {
    const siteLake = readFileSync(join(SITE, "lakefile.toml"), "utf8")
    expect(roots(lake)).toEqual(roots(siteLake))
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
