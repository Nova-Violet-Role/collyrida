// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Which engine a measurement is measuring.
//
// The live scripts used to bind the FROZEN build (`dist-caliber`), which is the
// lane that must never move. A comparison pointed at a frozen build can never
// observe a fix: it reports on an engine we do not ship. That is not a small
// bookkeeping error — it is the difference between a measurement and a memory.
//
// So the build is named, and the name is checked against what the build actually
// contains. A build missing a fix is refused by name instead of quietly
// producing a figure attributed to the wrong engine.
//
// The markers below are the three changes the frozen build predates. Each one is
// a capability, not a version string: a version can be bumped without a rebuild,
// and a string in a file is only evidence that somebody typed it.
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

/** The engine under test: the build our changes land in. */
export const BUILD_UNDER_TEST = "dist-collyrida"

/** The lane that must not move, and therefore cannot show a change. */
export const FROZEN_BUILD = "dist-caliber"

const MARKERS = [
  {
    file: "adapter/caliber-adapter.js",
    needle: "chargeTokens",
    names: "the billing settlement",
  },
  {
    file: "governor.js",
    needle: "nestEnvelope",
    names: "the user's envelope",
  },
  {
    file: "governor.js",
    needle: "codelSigmaMultiple",
    names: "the derived CoDel target",
  },
]

/**
 * What this build is missing, in words. Empty means current.
 *
 * A missing file is reported as a missing file rather than as a missing marker:
 * "governor.js is absent" and "the envelope is absent" send a reader to
 * different places.
 */
export function engineGaps(buildDir) {
  const gaps = []
  for (const marker of MARKERS) {
    const path = join(buildDir, marker.file)
    if (!existsSync(path)) {
      const said = `${marker.file} is absent`
      if (!gaps.includes(said)) gaps.push(said)
      continue
    }
    if (!readFileSync(path, "utf8").includes(marker.needle)) {
      gaps.push(`${marker.names} is absent (no ${marker.needle} in ${marker.file})`)
    }
  }
  return gaps
}

/** A build described by what it is, so a figure cannot travel without it. */
export function describeBuild(buildDir) {
  const gaps = engineGaps(buildDir)
  return { build: buildDir, current: gaps.length === 0, gaps }
}

/**
 * Resolve the build a harness should measure.
 *
 * The default is the engine under test. `CALIBER_EVAL_BUILD` may name another,
 * because measuring the frozen lane is a legitimate thing to do — but the result
 * says so, and `requireCurrent` is how a caller that needs a current engine
 * refuses a stale one instead of reporting its numbers as current.
 */
export function resolveEvalBuild(root) {
  const name = process.env.CALIBER_EVAL_BUILD ?? BUILD_UNDER_TEST
  return describeBuild(resolve(root, "..", name))
}

/** Refuse, by name, a build that cannot show the fixes it is asked about. */
export function requireCurrent(described) {
  if (described.current) return described
  throw new Error(
    `the build ${described.build} is not the current engine:\n  - ${described.gaps.join("\n  - ")}\n` +
      `Rebuild it, or select the engine under test with CALIBER_EVAL_BUILD=${BUILD_UNDER_TEST}.`,
  )
}
