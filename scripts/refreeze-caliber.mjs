// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Deliberate refreeze: rebuild dist-caliber, then rewrite its manifest
// from the tree in the same act. The manifest lives inside the tree it
// locks; this script is the visible act the freeze contract names.
import { createHash } from "node:crypto"
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const here = resolve(join(fileURLToPath(import.meta.url), ".."))
const tree = join(here, "..", "Caliber-User-SDK", "dist-caliber")
const manifestPath = join(tree, "caliber-freeze.json")

const existing = JSON.parse(readFileSync(manifestPath, "utf8"))

const walk = (dir) => {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

const files = {}
for (const full of walk(tree).sort()) {
  const rel = relative(tree, full).split(sep).join("/")
  if (rel === "caliber-freeze.json") continue
  files[rel] = createHash("sha256").update(readFileSync(full)).digest("hex")
}

const manifest = { reason: existing.reason, tree: existing.tree, files }
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8")
console.log(`refrozen ${Object.keys(files).length} files in ${existing.tree}`)
