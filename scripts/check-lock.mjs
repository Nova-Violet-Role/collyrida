// The lock: what TODO.md and ROADMAP.md claim about the tree, checked
// against the tree.
//
// A lock is a claim plus a way to catch the claim going stale. This holds
// the claims that a document can make about the tree — which paths exist,
// how many suites each side has, how many proofs the site carries — and
// checks each one. When a lane changes the tree, the lock fails and the
// document is corrected, rather than the document quietly drifting.
//
// Usage: node check-lock.mjs <lockfile.json>
//
// The lock file is JSON:
//   {
//     "paths":      { "<relative path>": true, ... },
//     "counts":     { "<label>": <number>, ... },
//     "checks":     [ { "label": "...", "command": [...], "expect": "..." } ]
//   }

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"

const lockPath = process.argv[2]
if (!lockPath) {
  console.error("usage: node check-lock.mjs <lockfile.json>")
  process.exit(2)
}

const lock = JSON.parse(readFileSync(lockPath, "utf8"))
// The lock may name its own root; by default the tree is the lock file's
// own directory. A copy of a lock can therefore be pointed at the real tree,
// which is how the control proves the checker can fail on one count alone.
const repoRoot = lock.root ? resolve(lock.root) : resolve(join(lockPath, ".."))
const failures = []

// 1. Paths: every path the lock says exists must exist.
for (const [path, expected] of Object.entries(lock.paths ?? {})) {
  const full = join(repoRoot, path)
  const present = existsSync(full)
  if (present !== expected) {
    failures.push(`path ${path}: expected ${expected ? "present" : "absent"}, found ${present ? "present" : "absent"}`)
  }
}

// 2. Counts: every count the lock states must match what is counted now.
const countNow = (rule) => {
  switch (rule.kind) {
    case "files-in": {
      const root = join(repoRoot, rule.path)
      if (!existsSync(root)) return 0
      let n = 0
      for (const entry of readdirSync(root)) {
        if (entry === "node_modules" || entry === ".git" || entry === ".lake") continue
        if (statSync(join(root, entry)).isDirectory()) n++
      }
      return n
    }
    case "files-in-ext": {
      const root = join(repoRoot, rule.path)
      if (!existsSync(root)) return 0
      return readdirSync(root).filter((e) => e.endsWith(rule.extension) && e !== "node_modules").length
    }
    case "suites-in": {
      const root = join(repoRoot, rule.path)
      if (!existsSync(root)) return 0
      return readdirSync(root).filter((e) => e.endsWith(".test.ts")).length
    }
    case "lines-in": {
      const root = join(repoRoot, rule.path)
      if (!existsSync(root)) return 0
      return readFileSync(root, "utf8").split("\n").length
    }
    default:
      throw new Error(`unknown count rule: ${rule.kind}`)
  }
}

for (const [label, spec] of Object.entries(lock.counts ?? {})) {
  const actual = countNow(spec)
  if (actual !== spec.count) {
    failures.push(`count ${label}: stated ${spec.count}, actual ${actual} (${spec.kind} ${spec.path ?? ""})`)
  }
}

// 3. Checks: a command whose output must contain a string.
const { spawnSync } = await import("node:child_process")

// A wildcard argument is expanded here, against the check's cwd, so the
// command runs without a shell and without a literal asterisk reaching it.
// The directory prefix ends at the last separator before the first asterisk;
// the rest is a filename pattern, matched as a glob.
//
// It returns an ARRAY of arguments, because a wildcard stands for several
// files and each one must reach the command as its own argument.
const expand = (arg, cwd) => {
  if (!arg.includes("*")) return [arg]
  const star = arg.indexOf("*")
  const slash = arg.lastIndexOf("/", star)
  const dir = slash === -1 ? cwd : join(cwd, arg.slice(0, slash))
  const pattern = arg.slice(slash + 1)
  if (!existsSync(dir)) return [arg]
  const matcher = new RegExp(
    `^${pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`,
  )
  const hits = readdirSync(dir).filter((name) => matcher.test(name))
  if (hits.length === 0) return [arg]
  return hits.map((name) => join(dir, name))
}

for (const check of lock.checks ?? []) {
  const cwd = join(repoRoot, check.cwd ?? ".")
  const [bin, ...rest] = check.command
  const args = rest.flatMap((a) => expand(a, cwd))
  const result = spawnSync(bin, args, {
    cwd,
    encoding: "utf8",
    timeout: check.timeoutMs ?? 600000,
    shell: false,
  })
  // Both streams: bun writes its test report to stderr.
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
  const code = result.status ?? 1

  // An instrument that could not read its subject is not the same finding as a
  // subject that failed. Lean's loose-file path fails on this machine as
  // `failed to read file '…olean.private'`, naming a DIFFERENT module each run,
  // while `lake build` exits 0 over the same artifacts — measured: 12 concurrent
  // `lean.exe` language servers hold the handles, the named file exists at
  // 1.4 MB, and the module name moved between three runs.
  //
  // Reporting that as "the axiom receipt is clean: FAIL" is a false accusation:
  // it says the proofs are unclean when nothing was read. It is reported by its
  // own name, and it still fails the lock, because the claim is unverified.
  const unreadable = check.instrumentFailure && output.includes(check.instrumentFailure) && !output.includes(check.expect)
  if (unreadable) {
    failures.push(
      `check ${check.label}: INSTRUMENT FAILED — the tool could not read its artifacts (${check.instrumentFailure}). ` +
        `The claim is unverified, not disproved. ${output.trim().split("\n").slice(-2).join(" | ")}`,
    )
    continue
  }

  if (code !== 0 && !check.allowNonZero) {
    failures.push(`check ${check.label}: exited ${code} — ${output.trim().split("\n").slice(-3).join(" | ")}`)
  }
  if (!output.includes(check.expect)) {
    failures.push(`check ${check.label}: output did not contain ${JSON.stringify(check.expect)} — ran ${bin} ${args.join(" ")}`)
  }

  // An expectation a bad output also satisfies is not a check. Measured: the
  // receipt's expectation was the prefix `depends on axioms: [propext`, which a
  // line reading `[propext, sorryAx]` satisfies — so a receipt carrying a sorry
  // passed the gate that exists to refuse it. A forbidden list makes the claim
  // falsifiable: any axiom outside the accepted base fails the lock by name.
  for (const forbidden of check.forbidden ?? []) {
    if (output.includes(forbidden)) {
      const line = output.split("\n").find((l) => l.includes(forbidden)) ?? ""
      failures.push(`check ${check.label}: output contained the forbidden axiom ${JSON.stringify(forbidden)} — ${line.trim()}`)
    }
  }
}

for (const failure of failures) console.log(`FAIL ${failure}`)
console.log(`lock=${lockPath} failures=${failures.length}`)
process.exit(failures.length === 0 ? 0 : 1)
