// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

// The live copy and the repository copy must be the same engine.
//
// The collyrida work is versioned in the repository (the fork tree mirrors
// the live one). The live tree compiles its own copy, because the loader
// resolves the provider's dependencies from that package. Two copies of one
// engine can drift, so this file compares them file by file: a port-back that
// lands in the repository and not in the live copy fails here instead of at
// the next build.
//
// The frozen main provider's build is a different matter — it is protected by
// `caliber-freeze.test.ts`, not by this one.
//
// The evolving source is called `src/collyrida` in the live package and
// `src/caliber` in the repository's fork tree; the roots are resolved by what
// exists, so one file serves both homes.
//
// The cross-tree comparison is opt-in (CALIBER_REPO_FORK_DIR names the other
// copy): the published suite must be green on a machine with no second
// checkout, so without the variable the comparison reports itself skipped
// rather than failed. The billing-settlement check below reads only this
// tree and always runs.

const LIVE = existsSync("src/collyrida") ? "src/collyrida" : "src/caliber"
const REPO = process.env.CALIBER_REPO_FORK_DIR
const forkTest = REPO === undefined ? test.skip : test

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

const relativeFiles = (root: string): string[] =>
  walk(root)
    .map((f) => relative(root, f).split(sep).join("/"))
    .sort()

describe("the live collyrida copy matches the repository's", () => {
  forkTest("both copies exist", () => {
    expect(existsSync(LIVE)).toBe(true)
    expect(existsSync(REPO!)).toBe(true)
  })

  forkTest("the file lists agree", () => {
    expect(relativeFiles(LIVE)).toEqual(relativeFiles(REPO!))
  })

  forkTest("every file has the same bytes", () => {
    const differing: string[] = []
    for (const file of relativeFiles(LIVE)) {
      if (sha256(join(LIVE, file)) !== sha256(join(REPO!, file))) differing.push(file)
    }
    expect(differing).toEqual([])
  })

  test("the live copy carries the billing settlement", () => {
    // A copy that lost the settlement would charge the request estimate only,
    // which is the defect the whole billing cycle closed.
    const adapter = join(LIVE, "adapter/caliber-adapter.ts")
    expect(readFileSync(adapter, "utf8")).toContain("billedTokensOf")
  })
})
