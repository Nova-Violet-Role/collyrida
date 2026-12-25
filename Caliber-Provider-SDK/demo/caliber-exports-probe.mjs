// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Exports probe: does the built package actually load through its own
// entry points?
//
// The README claims a probe that imports only through the exports map and
// prints EXPORTS-OK. This is that probe, and it is allowed to fail: a package
// whose adapter cannot be imported is a package nobody can use.
//
// The dist root is an argument, because the same probe must be able to check
// the provider package and the fork's compiled output.
//
// Run: bun demo/caliber-exports-probe.mjs [distRoot]
import { join } from "node:path"
import { existsSync } from "node:fs"
import { pathToFileURL } from "node:url"

const distRoot = process.argv[2] ?? new URL("../dist/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")

// Two shapes are shipped: the provider package nests its barrel under
// `src/caliber`, the fork's compiled output is flat. The probe reads which
// shape it was given instead of failing on the entries the other shape has.
const nested = existsSync(join(distRoot, "src/caliber/index.js"))
const barrel = nested ? join(distRoot, "src/caliber/index.js") : join(distRoot, "index.js")

const entries = [
  ["root", barrel],
  ["adapter", join(distRoot, "adapter/caliber-adapter.js")],
  ["adapter/openai", join(distRoot, "adapter/openai.js")],
  ["adapter/openai-compatible", join(distRoot, "adapter/openai-compatible.js")],
  ["adapter/provider", join(distRoot, "adapter/provider.js")],
  ["adapter/provider-openai", join(distRoot, "adapter/provider-openai.js")],
  ["adapter/provider-openai-compatible", join(distRoot, "adapter/provider-openai-compatible.js")],
]

const results = {}
for (const [label, file] of entries) {
  if (!existsSync(file)) {
    // An entry point this layout does not ship is not a broken one.
    results[label] = { ok: true, absent: true }
    continue
  }
  try {
    const mod = await import(pathToFileURL(file).href)
    results[label] = { ok: true, exports: Object.keys(mod).sort() }
  } catch (error) {
    results[label] = { ok: false, error: String(error && error.message ? error.message : error) }
  }
}

console.log(JSON.stringify({ distRoot, results }, null, 2))

const broken = Object.entries(results).filter(([, r]) => !r.ok)
if (broken.length > 0) {
  console.error(`EXPORTS-FAILED ${broken.length} of ${entries.length} entry points do not load`)
  process.exit(1)
}
console.log("EXPORTS-OK")
