// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Snapshot the live collyrida tree (unversioned) into a hash manifest
// in this versioned repo (RR-24). Usage:
//   node scripts/snapshot-live-tree.mjs            write manifest
//   node scripts/snapshot-live-tree.mjs --check    verify tree vs manifest
// Optional env: LIVE_TREE (tree root), LIVE_MANIFEST (manifest path).
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = dirname(here)
const treeRoot = process.env.LIVE_TREE ?? "D:/OPENCODE-SRC/opencode-dev/packages/llm/src/collyrida"
const manifestPath = process.env.LIVE_MANIFEST ?? join(repoRoot, "live-tree-manifest.json")
const check = process.argv.includes("--check")

function walk(dir, out) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    const stat = statSync(full)
    if (stat.isDirectory()) walk(full, out)
    else if (stat.isFile()) out.push(full)
  }
  return out
}

function snapshot() {
  const files = {}
  for (const full of walk(treeRoot, [])) {
    const rel = relative(treeRoot, full).split("\\").join("/")
    const bytes = readFileSync(full)
    files[rel] = { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length }
  }
  return { treeRoot, fileCount: Object.keys(files).length, files }
}

const current = snapshot()
if (check) {
  if (!existsSync(manifestPath)) {
    console.log(`SNAPSHOT-MISSING ${manifestPath}`)
    process.exit(1)
  }
  const recorded = JSON.parse(readFileSync(manifestPath, "utf8"))
  const problems = []
  for (const [rel, meta] of Object.entries(recorded.files)) {
    const now = current.files[rel]
    if (!now) problems.push(`missing ${rel}`)
    else if (now.sha256 !== meta.sha256 || now.size !== meta.size) problems.push(`changed ${rel}`)
  }
  for (const rel of Object.keys(current.files)) {
    if (!(rel in recorded.files)) problems.push(`added ${rel}`)
  }
  if (problems.length) {
    console.log(`SNAPSHOT-DRIFT ${problems.length} file(s): ${problems.slice(0, 5).join("; ")}`)
    process.exit(1)
  }
  console.log(`SNAPSHOT-OK ${current.fileCount} files hash-identical to manifest`)
} else {
  const out = JSON.stringify(current, null, 2) + "\n"
  mkdirSync(dirname(manifestPath), { recursive: true })
  writeFileSync(manifestPath, out, "utf8")
  console.log(`SNAPSHOT-WRITTEN ${current.fileCount} files -> ${manifestPath}`)
}
