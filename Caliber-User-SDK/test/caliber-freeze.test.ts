// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

// The main provider's build is FROZEN, and this file is the control that
// keeps it frozen.
//
// Two builds live side by side:
//
//   dist-caliber/      the main provider's build. Its opencode.jsonc entry
//                      must not change, and its bytes must not change while
//                      the collyrida work is in flight. Rebuilding it changes
//                      the operator's live connection without anyone asking.
//
//   dist-collyrida/    the collyrida build. This is where the collyrida work
//                      lands and where every rebuild goes.
//
// The manifest `caliber-freeze.json` records the sha256 of every file in the
// frozen build. When the main provider is deliberately updated, the manifest is
// updated in the same commit — a visible act, not a side effect of an import.
//
// The control bites on purpose: if the frozen build is rebuilt by accident,
// this test fails and names the files that changed.
//
// The file runs in two homes — the live package and the repository's fork
// tree — so the roots are resolved by what exists, not by where the file sits.

// The manifest lives INSIDE the tree it locks, so it travels with its subject:
// copy the build and the lock goes with it, and no package-level file can
// appear to govern a tree it does not name.
const FROZEN = "dist-caliber"
const COLLYRIDA = "dist-collyrida"
const MANIFEST = join(FROZEN, "caliber-freeze.json")

interface FreezeManifest {
  readonly reason: string
  readonly tree: string
  readonly files: Record<string, string>
}

const sha256 = (file: string): string => createHash("sha256").update(readFileSync(file)).digest("hex")

const walk = (root: string, dir = root): string[] => {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(root, full))
    else out.push(full)
  }
  return out
}

const manifest = (): FreezeManifest => JSON.parse(readFileSync(MANIFEST, "utf8")) as FreezeManifest

describe("the main provider's build is frozen", () => {
  test("the manifest exists and names the frozen tree", () => {
    expect(existsSync(MANIFEST)).toBe(true)
    const frozen = manifest()
    expect(frozen.tree).toBe(FROZEN)
    expect(Object.keys(frozen.files).length).toBeGreaterThan(0)
  })

  test("every file of the frozen build still hashes to its recorded value", () => {
    const frozen = manifest()
    const changed: string[] = []
    for (const [file, hash] of Object.entries(frozen.files)) {
      const path = join(FROZEN, file)
      if (!existsSync(path)) {
        changed.push(`${file} (missing)`)
        continue
      }
      if (sha256(path) !== hash) changed.push(file)
    }
    expect(changed).toEqual([])
  })

  test("the frozen build carries no file the manifest does not name", () => {
    const frozen = manifest()
    // The manifest sits inside the tree it locks, so it inventories everything
    // except itself: a file cannot carry its own hash.
    const present = walk(FROZEN)
      .map((f) => relative(FROZEN, f).split(sep).join("/"))
      .filter((f) => f !== "caliber-freeze.json")
    const extra = present.filter((f) => !(f in frozen.files))
    expect(extra).toEqual([])
  })

  test("the collyrida build is a separate tree, not a copy of the frozen one", () => {
    // Inventory witness (RRD-88): both builds compile the same source, so a
    // shared file may legitimately hash identically after a deliberate
    // refresh. Replacement of one tree by the other would equalize the
    // inventories; the frozen build carries only the caliber scope while
    // the collyrida build carries the full tree.
    expect(existsSync(COLLYRIDA)).toBe(true)
    const frozenCount = walk(FROZEN).filter(
      (f) => relative(FROZEN, f).split(sep).join("/") !== "caliber-freeze.json",
    ).length
    const collyridaCount = walk(COLLYRIDA).length
    expect(collyridaCount).toBeGreaterThan(frozenCount)
  })
})
