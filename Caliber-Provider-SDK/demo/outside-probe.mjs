// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// The outside proof for the provider driver.
//
// A probe that reads the exports map and imports files by path proves the
// files load. It does NOT prove the map works: a consumer resolves the map
// through the package NAME, with the package's own `exports` field deciding
// which file it gets. A broken map can leave every file loadable while the
// package itself cannot be imported.
//
// So this installs the package into a clean consumer directory and imports
// every entry by name, exactly as a consumer would. Nothing here reads the
// map: the resolver does that.
//
// Usage: node outside-probe.mjs <packageDir>
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync } from "node:fs"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { spawnSync } from "node:child_process"

const packageDir = process.argv[2]
if (!packageDir) {
  console.error("usage: node outside-probe.mjs <packageDir>")
  process.exit(2)
}
// Absolute, because the probe below runs in the consumer's directory and a
// relative path would resolve against the consumer instead of the package.
const packageRoot = resolve(packageDir)

// A clean consumer, with the package installed by its own name.
const consumer = mkdtempSync(join(tmpdir(), "collyrida-consumer-"))
writeFileSync(
  join(consumer, "package.json"),
  JSON.stringify({ name: "collyrida-consumer", private: true, type: "module" }, null, 2),
)
mkdirSync(join(consumer, "node_modules"), { recursive: true })

// The install is a link, so the consumer resolves the package's own name and
// the package's own `exports` field — the same path npm would give it.
//
// A directory junction is made by Node itself, with no shell in the way:
// `cmd /c mklink /J` mangles the `/J` switch when the arguments carry
// forward slashes.
const link = join(consumer, "node_modules", "caliber-provider-sdk")
try {
  symlinkSync(packageRoot, link, "junction")
} catch (error) {
  console.error("the consumer could not link the package:", String(error.message ?? error))
  process.exit(1)
}

// Every entry point the package declares, read from the map BY THE CONSUMER.
const probe = `
const pkg = JSON.parse(await Bun.file(${JSON.stringify(join(consumer, "package.json"))}).text())
const spec = JSON.parse(await Bun.file(${JSON.stringify(join(packageRoot, "package.json"))}).text())
const results = {}
for (const entry of Object.keys(spec.exports)) {
  const name = entry === "." ? "caliber-provider-sdk" : "caliber-provider-sdk/" + entry.slice(2)
  try {
    const mod = await import(name)
    results[entry] = { ok: true, exports: Object.keys(mod).sort() }
  } catch (error) {
    results[entry] = { ok: false, error: String(error && error.message ? error.message : error) }
  }
}
console.log(JSON.stringify(results, null, 2))
const broken = Object.entries(results).filter(([, r]) => !r.ok)
if (broken.length > 0) {
  console.error("OUTSIDE-PROBE-FAILED " + broken.length + " of " + Object.keys(results).length + " entries do not import by name")
  process.exit(1)
}
console.log("OUTSIDE-PROBE-OK")
`
const script = join(consumer, "probe.mjs")
writeFileSync(script, probe)

const run = spawnSync("bun", [script], { cwd: consumer, encoding: "utf8" })
process.stdout.write(run.stdout ?? "")
process.stderr.write(run.stderr ?? "")
console.log(`consumer=${consumer}`)
process.exit(run.status ?? 1)
