// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Pack one driver from its profile.
//
// One source tree, two artifacts. The profile says what belongs to each driver;
// this reads it and produces the zip, so the split stays data rather than a
// second build script that can drift from the first.
//
// The zip is derived output: it is regenerable by a printed command, and its
// sha256 and byte count are measured AFTER the write, never taken from the
// packer's own exit code.
//
//   node scripts/pack-profile.mjs profiles/caliber-user-sdk.profile.json artifacts/caliber-user-sdk.zip
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"

const here = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(here, "..")

const profilePath = process.argv[2]
const outPath = process.argv[3]

if (!profilePath || !outPath) {
  console.error("usage: node scripts/pack-profile.mjs <profile.json> <out.zip>")
  process.exit(2)
}

const profile = JSON.parse(readFileSync(resolve(REPO, profilePath), "utf8"))

const walk = (dir) => {
  const out = []
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".lake" || entry === ".git") continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

// An exclude is a directory name or a path prefix. Patterns with `*` are matched
// by name, which is all the profiles use: node_modules and .lake appear at any
// depth and are never shipped.
const excluded = (rel) => {
  const parts = rel.split("/")
  for (const rule of profile.excludes ?? []) {
    const name = rule.replace(/\*\*\//g, "").replace(/\/\*\*/g, "")
    if (name.includes("*")) continue
    if (rel === name || rel.startsWith(name + "/")) return true
    if (parts.includes(name)) return true
  }
  return false
}

const files = []
for (const include of profile.includes ?? []) {
  const full = join(REPO, include)
  if (!existsSync(full)) {
    console.error(`PACK-FAIL include does not exist: ${include}`)
    process.exit(1)
  }
  const found = statSync(full).isDirectory() ? walk(full) : [full]
  for (const file of found) {
    const rel = relative(REPO, file).split(sep).join("/")
    if (excluded(rel)) continue
    files.push(rel)
  }
}

// A repo check holds for the repository and is false inside a shipped copy: it
// reads the other driver, the old era build, the proof site, or an absolute path
// on the development machine. Shipping one ships a broken suite — measured, the
// user artifact ran 143 pass / 19 fail before this narrowing existed. The
// profile names them, so the exclusion is declared rather than silent.
const repoChecks = new Set((profile.repoChecks ?? []).map((s) => `${s}.test.ts`))
const dropped = []
const shipped = []
for (const rel of files) {
  const name = rel.split("/").pop()
  if (rel.includes("/test/") && repoChecks.has(name)) dropped.push(rel)
  else shipped.push(rel)
}
if (dropped.length > 0) {
  console.error(`PACK-SCOPE dropped ${dropped.length} repo check(s): ${dropped.map((d) => d.split("/").pop()).join(", ")}`)
}

const unique = [...new Set(shipped)].sort()
if (unique.length === 0) {
  console.error("PACK-FAIL no files matched the profile")
  process.exit(1)
}

const out = resolve(REPO, outPath)
mkdirSync(dirname(out), { recursive: true })

// The archive is written from a staging list so the zip contains exactly the
// declared set, with repo-relative paths preserved: a consumer unpacks a tree
// that mirrors the source layout.
const listPath = out + ".filelist"
writeFileSync(listPath, unique.join("\n") + "\n", "utf8")

// Relative paths under cwd: an absolute `D:\…` makes bsdtar read `D:` as a
// remote host (`Cannot connect to D: resolve failed`), measured Dec 22.
execFileSync(
  "tar",
  ["-a", "-c", "-f", relative(REPO, out), "-T", relative(REPO, listPath)],
  { cwd: REPO, stdio: ["ignore", "pipe", "pipe"] },
)

// Measured after the write.
const bytes = statSync(out).size
const sha = createHash("sha256").update(readFileSync(out)).digest("hex")

const record = {
  profile: profile.name,
  driver: profile.driver,
  artifact: profile.artifact,
  zip: relative(REPO, out).split(sep).join("/"),
  files: unique.length,
  bytes,
  sha256: sha,
}

const recordPath = out.replace(/\.zip$/, "") + ".json"
writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n", "utf8")

console.log(JSON.stringify(record, null, 2))
console.log(`PACK-OK ${record.zip} files=${record.files} bytes=${record.bytes}`)
