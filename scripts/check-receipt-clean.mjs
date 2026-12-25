// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Asserts the axiom receipt is present AND clean.
//
// `lake env lean AxiomAudit.lean` prints one `depends on axioms: [...]` line
// per theorem. A bare prefix expectation also matches `[propext, sorryAx]`,
// so the lock checks through this wrapper instead of the bare command: the
// receipt must carry the expected prefix on at least one line and none of
// the forbidden patterns on any line.
//
// Usage:
//   node scripts/check-receipt-clean.mjs [auditFile] [forbidden...]
//   node scripts/check-receipt-clean.mjs --scan-text "<receipt text>" [forbidden...]
//
// The audit path resolves against the current directory; the lake run happens
// in the audit file's own directory when it holds a lakefile (otherwise where
// invoked). --scan-text scans literal text instead of running lean: the
// standing negative control. Exit 0 clean, 1 forbidden found, 2 ran nothing.

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { dirname, resolve, basename, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const PREFIX = "depends on axioms: [propext"
const DEFAULT_FORBIDDEN = ["sorryAx"]
const INNER_TIMEOUT_MS = 840000

const scan = (output, forbidden) => {
  const lines = output.split("\n")
  const receipted = lines.filter((l) => l.includes(PREFIX)).length
  for (const pattern of forbidden) {
    const hit = lines.find((l) => l.includes(pattern))
    if (hit !== undefined) return { ok: false, receipted, pattern, hit: hit.trim() }
  }
  return { ok: receipted > 0, receipted }
}

const fail = (code, line) => {
  console.log(line)
  process.exit(code)
}

const args = process.argv.slice(2)
if (args[0] === "--scan-text") {
  const text = args[1] ?? ""
  const rest = args.slice(2)
  const list = rest.length > 0 ? rest : DEFAULT_FORBIDDEN
  const result = scan(text, list)
  if (!result.ok && result.pattern !== undefined) {
    fail(1, `RECEIPT-FORBIDDEN ${result.pattern} in: ${result.hit}`)
  }
  if (!result.ok) fail(1, "RECEIPT-NO-RECEIPT no expected-prefix line scanned")
  fail(0, `RECEIPT-CLEAN ${result.receipted} prefix lines, 0 forbidden`)
}

const auditArg = args[0] ?? join(here, "..", "..", "lean-cover", "AxiomAudit.lean")
const rest = args.slice(1)
const list = rest.length > 0 ? rest : DEFAULT_FORBIDDEN
const full = resolve(auditArg)
if (!existsSync(full)) fail(2, `RECEIPT-ERROR no such audit file: ${auditArg}`)
const dir = dirname(full)
const runCwd = existsSync(join(dir, "lakefile.toml")) ? dir : process.cwd()
const fileArg = runCwd === dir ? basename(full) : full
const result = spawnSync("lake", ["env", "lean", fileArg], {
  cwd: runCwd,
  encoding: "utf8",
  timeout: INNER_TIMEOUT_MS,
  shell: false,
})
const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
if (result.error !== undefined || result.status === null) {
  fail(2, `RECEIPT-ERROR lake run failed: ${(result.error ?? "timeout").toString().split("\n")[0]}`)
}
if (result.status !== 0) {
  fail(2, `RECEIPT-ERROR lake exited ${result.status} — receipt unverified, not disproved`)
}
const scanned = scan(output, list)
if (!scanned.ok && scanned.pattern !== undefined) {
  fail(1, `RECEIPT-FORBIDDEN ${scanned.pattern} in: ${scanned.hit}`)
}
if (!scanned.ok) fail(1, "RECEIPT-NO-RECEIPT no expected-prefix line from the run")
fail(0, `RECEIPT-CLEAN ${scanned.receipted} prefix lines, 0 forbidden`)
