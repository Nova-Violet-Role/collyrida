// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Launcher: drive opencode-dev directly, both Collyrida variants.
//
// Phase 0 (Lean first): runs eval/CaliberMeasure.lean under the v4.36.0 pin
// and captures the proved numbers. Every README contrast pairs one of these
// lines with a runtime number from the phases below — a claim with no
// runtime counterpart is printed as proved-but-unmeasured, never as Real.
//
// Phase 1 (3.3): one governed turn per lane, same prompt, same model
// (muse-spark-1.3-contributor, max effort): wall time, output size, exit.
// Phase 2 (3.4): a four-turn growing-context session per lane, continued
// with -s: per-turn wall time and output size.
//
// Lanes: cpa-gui (live Collyrida) vs refuseless (frozen caliber).
// Bills are NOT measured here — headless `run` prints text, not usage.
// The bill column comes from the SDK-level tap (eval-adapters.json); the
// launcher says so wherever the two are printed together.
//
// Usage: CALIBER_EVAL_LANES="cpa-gui,refuseless" bun eval/caliber-eval-launcher.mjs
// Output: eval/eval-launcher.json
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const COLLYRIDA = resolve(here, "..", "..")
const LEAN_COVER = resolve(COLLYRIDA, "..", "lean-cover")
const OPENCODE = resolve(COLLYRIDA, "..", "opencode-dev", "packages", "opencode", "src", "index.ts")
const SCRATCH = resolve(COLLYRIDA, "..", "scratch", "launcher")
const MODEL = process.env.CALIBER_EVAL_MODEL ?? "muse-spark-1.3-contributor"
const LANES = (process.env.CALIBER_EVAL_LANES ?? "cpa-gui").split(",")
const TURN_TIMEOUT_MS = Number(process.env.CALIBER_EVAL_TURN_TIMEOUT_MS ?? 540000)

const PROMPT_33 = "Write numbered facts 1-5 about the number 7. One line each. List only."
const SESSION_TURNS = [
  "Write numbered facts 1-5 about the number 7. One line each. List only.",
  "Now add facts 6-10 about the number 7, keeping the earlier five in mind. Number every line.",
  "Summarize all ten facts in one paragraph.",
  "Translate that paragraph to French, exactly.",
]

const leanNumbers = () => {
  const out = {}
  const r = spawnSync("lake", ["env", "lean", join(here, "CaliberMeasure.lean")], {
    cwd: LEAN_COVER,
    encoding: "utf8",
    timeout: 900000,
  })
  if (r.status !== 0) {
    console.error(`LEAN-PROBE-FAIL\n${r.stderr}`)
    process.exit(2)
  }
  for (const line of r.stdout.split("\n")) {
    const m = line.match(/^"([^=]+)=([^"]*)"$/)
    if (m) out[m[1]] = m[2]
  }
  return out
}

const runOnce = (lane, message, sessionId, db) => {
  const args = ["run", "-m", `${lane}/${MODEL}`, ...(sessionId ? ["-s", sessionId] : []), message]
  const startedAt = Date.now()
  const r = spawnSync("bun", [OPENCODE, ...args], {
    cwd: SCRATCH,
    env: { ...process.env, OPENCODE_DB: db },
    encoding: "utf8",
    timeout: TURN_TIMEOUT_MS,
  })
  return {
    wallMs: Date.now() - startedAt,
    exit: r.status,
    stdout: (r.stdout ?? "").trim(),
    stderrTail: (r.stderr ?? "").split("\n").slice(-3).join("\n"),
  }
}

const newestSession = (db) => {
  const r = spawnSync("bun", [OPENCODE, "session", "list"], {
    cwd: SCRATCH,
    env: { ...process.env, OPENCODE_DB: db },
    encoding: "utf8",
    timeout: 60000,
  })
  for (const line of (r.stdout ?? "").split("\n")) {
    const m = line.match(/^(ses_\S+)\s/)
    if (m) return m[1]
  }
  return null
}

mkdirSync(SCRATCH, { recursive: true })
const lean = leanNumbers()
console.log(`LEAN-OK ${Object.keys(lean).length} numbers`)

const runs = []
for (const lane of LANES) {
  const db = join(SCRATCH, `launcher-${lane}.db`)
  // 3.3: one governed turn, same prompt.
  const single = runOnce(lane, PROMPT_33, null, db)
  runs.push({
    lane,
    kind: "single",
    turn: 1,
    wallMs: single.wallMs,
    chars: single.stdout.length,
    exit: single.exit,
  })
  console.log(`${lane} single: ${single.wallMs}ms ${single.stdout.length}ch exit=${single.exit}`)
  // 3.4: four-turn growing-context session.
  let sessionId = null
  for (let i = 0; i < SESSION_TURNS.length; i += 1) {
    const turn = runOnce(lane, SESSION_TURNS[i], sessionId, db)
    if (!sessionId) sessionId = newestSession(db)
    runs.push({ lane, kind: "session", turn: i + 1, wallMs: turn.wallMs, chars: turn.stdout.length, exit: turn.exit })
    console.log(`${lane} session t${i + 1}: ${turn.wallMs}ms ${turn.stdout.length}ch exit=${turn.exit}`)
    if (turn.exit !== 0) break
  }
}

// Merge by lane: a re-run replaces only its own lanes, so a multi-lane
// campaign accumulates instead of overwriting.
const outPath = join(here, "eval-launcher.json")
let prior = { runs: [] }
if (existsSync(outPath)) {
  try {
    prior = JSON.parse(readFileSync(outPath, "utf8"))
  } catch {
    prior = { runs: [] }
  }
}
const kept = (prior.runs ?? []).filter((r) => !LANES.includes(r.lane))
const report = { startedAt: new Date().toISOString(), model: MODEL, lean, runs: [...kept, ...runs] }
writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n")
console.log("LAUNCHER-OK eval/eval-launcher.json")
