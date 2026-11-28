import { describe, expect, test } from "bun:test"
import { resolveCaliberEnabled } from "../src/caliber/service"

describe("the caliber switch", () => {
  test("is on when nothing is set, because the provider entry is the switch", () => {
    expect(resolveCaliberEnabled(undefined)).toBe(true)
    expect(resolveCaliberEnabled("")).toBe(true)
    expect(resolveCaliberEnabled("   ")).toBe(true)
  })

  test("is turned off by an explicit false, so a test can disable it without editing jsonc", () => {
    expect(resolveCaliberEnabled("false")).toBe(false)
    expect(resolveCaliberEnabled("FALSE")).toBe(false)
    expect(resolveCaliberEnabled("0")).toBe(false)
    expect(resolveCaliberEnabled("off")).toBe(false)
    expect(resolveCaliberEnabled(" false ")).toBe(false)
  })

  test("never disagrees with the default, so a stale shell profile cannot flip it", () => {
    expect(resolveCaliberEnabled("true")).toBe(true)
    expect(resolveCaliberEnabled("1")).toBe(true)
    expect(resolveCaliberEnabled("anything else")).toBe(true)
  })

  test("is read in exactly one place, so a second rule cannot appear", async () => {
    // Walk this PACKAGE, not the repo: the guard is about these sources. The
    // package and the fork lay them out differently, so the walk discovers the
    // tree rather than naming files, and it skips tests (which set the variable
    // on purpose) and build output.
    const root = Bun.fileURLToPath(new URL("../", import.meta.url))
    const exact = /OPENCODE_CALIBER(?!_)/u
    const reads: string[] = []
    const skip = /(^|[\\/])(test|node_modules|dist|dist-caliber|\.pack[^\\/]*|\.pk\d)([\\/]|$)/u

    for await (const entry of new Bun.Glob("**/*.ts").scan({ cwd: root, onlyFiles: true })) {
      if (skip.test(entry)) continue
      const text = await Bun.file(new URL(entry, new URL("../", import.meta.url))).text()
      for (const line of text.split("\n")) {
        const trimmed = line.trim()
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) continue
        if (exact.test(trimmed)) reads.push(`${entry}: ${trimmed}`)
      }
    }

    expect(reads).toHaveLength(1)
    expect(reads[0]).toContain("process.env.OPENCODE_CALIBER")
    expect(reads[0]).toContain("resolveCaliberEnabled")
  })
})
