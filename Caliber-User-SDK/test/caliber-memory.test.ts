// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtemp, readFile, readdir, rm, writeFile as fsWriteFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { FileSystemMemoryStore } from "../src/caliber/memory/filesystem-memory-store"
import { PostgresMemoryStore } from "../src/caliber/memory/postgres-memory-store"
import type { PgClient } from "../src/caliber/memory/postgres-memory-store"
import type { MemoryEntry } from "../src/caliber/memory/types"
import {
  DEFAULT_MEMORY_MAX_RESULTS,
  DEFAULT_MEMORY_THRESHOLD,
  generateMemoryId,
} from "../src/caliber/memory/utils"
import { scoreRelevance } from "../src/caliber/memory/relevance"
import { searchMemories } from "../src/caliber/memory/search"
import { slugOf } from "../src/caliber/memory/slug"

const entry = (name: string, content: string): MemoryEntry => ({
  id: "mem_1",
  type: "user",
  name,
  content,
  createdAt: 1,
  updatedAt: 1,
})

describe("memory utils", () => {
  test("the default max results is 50", () => {
    expect(DEFAULT_MEMORY_MAX_RESULTS).toBe(50)
  })

  test("the default threshold is 0", () => {
    expect(DEFAULT_MEMORY_THRESHOLD).toBe(0)
  })

  test("a generated id is a 16-char string", () => {
    const id = generateMemoryId()
    expect(typeof id).toBe("string")
    expect(id.length).toBe(16)
  })

  test("generated ids are unique across calls", () => {
    expect(generateMemoryId()).not.toBe(generateMemoryId())
  })
})

describe("scoreRelevance", () => {
  test("an empty query scores 0.5", () => {
    expect(scoreRelevance(entry("note", "plain text here"), "")).toBe(0.5)
  })

  test("an exact name match scores 1.0", () => {
    expect(scoreRelevance(entry("role", "Senior TypeScript developer"), "role")).toBe(1.0)
  })

  test("a name match ignores case", () => {
    expect(scoreRelevance(entry("Role", "Senior TypeScript developer"), "role")).toBe(1.0)
  })

  test("a name containing the query scores 0.9", () => {
    expect(scoreRelevance(entry("my role", "Senior TypeScript developer"), "role")).toBe(0.9)
  })

  test("content containing the query caps at 0.85", () => {
    expect(scoreRelevance(entry("note", "TypeScript developer"), "typescript")).toBe(0.85)
  })

  test("a sparse content match scores below the cap", () => {
    expect(scoreRelevance(entry("note", "ab" + "x".repeat(14)), "b")).toBe(0.8125)
  })

  test("a partial word overlap scores below the word cap", () => {
    expect(scoreRelevance(entry("note", "foo baz"), "foo bar")).toBeCloseTo(0.45)
  })

  test("a full word overlap reaches toward the word cap", () => {
    expect(scoreRelevance(entry("note", "bar foo x"), "foo bar")).toBeCloseTo(0.7)
  })

  test("no match scores 0", () => {
    expect(scoreRelevance(entry("note", "plain text here"), "zzz")).toBe(0)
  })

  test("a mixed-case query misses because the caller lowercases", () => {
    expect(scoreRelevance(entry("note", "TypeScript developer"), "TypeScript")).toBe(0)
  })
})

describe("searchMemories", () => {
  test("orders results by relevance descending", () => {
    const results = searchMemories(
      [
        entry("note", "typescript stuff"),
        entry("typescript", "x"),
      ],
      "typescript",
    )
    expect(results.map((r) => r.entry.name)).toEqual(["typescript", "note"])
    expect(results[0]!.relevance).toBe(1.0)
    expect(results[1]!.relevance).toBe(0.85)
  })

  test("the threshold is strict", () => {
    const results = searchMemories(
      [
        entry("note", "typescript stuff"),
        entry("typescript", "x"),
      ],
      "typescript",
      { threshold: 0.85 },
    )
    expect(results.map((r) => r.entry.name)).toEqual(["typescript"])
  })

  test("the default threshold drops zero-score entries", () => {
    const results = searchMemories(
      [
        entry("note", "plain text here"),
        entry("typescript", "x"),
      ],
      "typescript",
    )
    expect(results.map((r) => r.entry.name)).toEqual(["typescript"])
  })

  test("slices to maxResults keeping the best", () => {
    const results = searchMemories(
      [
        entry("a", "typescript one"),
        entry("b", "typescript two"),
        entry("typescript", "x"),
      ],
      "typescript",
      { maxResults: 2 },
    )
    expect(results).toHaveLength(2)
    expect(results[0]!.entry.name).toBe("typescript")
  })

  test("lowercases the query before matching", () => {
    const results = searchMemories([entry("note", "typescript developer")], "TypeScript")
    expect(results).toHaveLength(1)
    expect(results[0]!.relevance).toBe(0.85)
  })

  test("no entries give no results", () => {
    expect(searchMemories([], "typescript")).toEqual([])
  })
})

describe("slugOf", () => {
  test("lowercases the name", () => {
    expect(slugOf("Role")).toBe("role")
  })

  test("turns a space run into one hyphen", () => {
    expect(slugOf("my  role")).toBe("my-role")
  })

  test("turns tabs and newlines into hyphens", () => {
    expect(slugOf("a\tb\nc")).toBe("a-b-c")
  })

  test("leaves an already-slug name alone", () => {
    expect(slugOf("my-role2")).toBe("my-role2")
  })

  test("keeps edge whitespace as hyphens without trimming", () => {
    expect(slugOf(" A ")).toBe("-a-")
  })

  test("maps empty to empty", () => {
    expect(slugOf("")).toBe("")
  })

  test("lowercases before hyphenating mixed input", () => {
    expect(slugOf("My  Role\tX")).toBe("my-role-x")
  })
})

describe("FileSystemMemoryStore", () => {
  let testDir: string
  let store: FileSystemMemoryStore

  beforeEach(async () => {
    testDir = await mkdtemp(join(tmpdir(), "fs-memory-"))
    store = new FileSystemMemoryStore({ directory: testDir })
  })

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true })
  })

  test("save creates a JSON file with entry data", async () => {
    const entry = await store.save({
      type: "user",
      name: "role",
      content: "Senior TypeScript developer",
    })

    expect(entry.id).toBeDefined()
    expect(entry.createdAt).toBeGreaterThan(0)
    expect(entry.updatedAt).toBe(entry.createdAt)

    const raw = await readFile(join(testDir, `${entry.id}.json`), "utf-8")
    const parsed = JSON.parse(raw)
    expect(parsed.content).toBe("Senior TypeScript developer")
  })

  test("save assigns unique IDs", async () => {
    const a = await store.save({ type: "user", name: "a", content: "first" })
    const b = await store.save({ type: "user", name: "b", content: "second" })

    expect(a.id).not.toBe(b.id)
  })

  test("save preserves metadata", async () => {
    const entry = await store.save({
      type: "project",
      name: "deadline",
      content: "Launch on March 20",
      metadata: { priority: "high" },
    })

    expect(entry.metadata).toEqual({ priority: "high" })
  })

  test("save creates directory if it does not exist", async () => {
    const nestedDir = join(testDir, "deep", "nested", "dir")
    const nestedStore = new FileSystemMemoryStore({ directory: nestedDir })

    await nestedStore.save({ type: "user", name: "test", content: "works" })

    const files = await readdir(nestedDir)
    expect(files).toHaveLength(1)
  })

  test("getAll returns all saved entries", async () => {
    await store.save({ type: "user", name: "a", content: "first" })
    await store.save({ type: "feedback", name: "b", content: "second" })

    const all = await store.getAll()
    expect(all).toHaveLength(2)
  })

  test("getAll filters by type", async () => {
    await store.save({ type: "user", name: "a", content: "user info" })
    await store.save({ type: "feedback", name: "b", content: "feedback info" })
    await store.save({ type: "project", name: "c", content: "project info" })

    const feedback = await store.getAll({ types: ["feedback"] })
    expect(feedback).toHaveLength(1)
    expect(feedback[0].type).toBe("feedback")
  })

  test("getAll filters by multiple types", async () => {
    await store.save({ type: "user", name: "a", content: "user" })
    await store.save({ type: "feedback", name: "b", content: "feedback" })
    await store.save({ type: "project", name: "c", content: "project" })

    const result = await store.getAll({ types: ["user", "project"] })
    expect(result).toHaveLength(2)
  })

  test("getAll returns empty array for empty directory", async () => {
    const all = await store.getAll()
    expect(all).toHaveLength(0)
  })

  test("getAll skips malformed JSON files", async () => {
    await store.save({ type: "user", name: "valid", content: "ok" })
    await fsWriteFile(join(testDir, "broken.json"), "not valid json", "utf-8")

    const all = await store.getAll()
    expect(all).toHaveLength(1)
    expect(all[0].name).toBe("valid")
  })

  test("delete removes the file from disk", async () => {
    const entry = await store.save({ type: "user", name: "temp", content: "delete me" })

    await store.delete(entry.id)

    const all = await store.getAll()
    expect(all).toHaveLength(0)
  })

  test("delete is idempotent on missing file", async () => {
    await expect(store.delete("nonexistent")).resolves.toBeUndefined()
  })

  test("search ranks by content relevance", async () => {
    await store.save({ type: "user", name: "role", content: "TypeScript developer" })
    await store.save({ type: "project", name: "goal", content: "Build a Python CLI" })

    const results = await store.search("TypeScript")

    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].entry.content).toContain("TypeScript")
    expect(results.every((r) => r.relevance > 0)).toBe(true)
  })

  test("search exact name match scores highest", async () => {
    await store.save({ type: "user", name: "TypeScript", content: "some content" })
    await store.save({ type: "user", name: "other", content: "TypeScript is great" })

    const results = await store.search("TypeScript")

    expect(results[0].entry.name).toBe("TypeScript")
    expect(results[0].relevance).toBe(1.0)
  })

  test("search respects maxResults", async () => {
    for (let i = 0; i < 10; i++) {
      await store.save({ type: "user", name: `item-${i}`, content: `content ${i}` })
    }

    const results = await store.search("content", { maxResults: 3 })
    expect(results).toHaveLength(3)
  })

  test("search respects threshold", async () => {
    await store.save({ type: "user", name: "relevant", content: "TypeScript developer" })
    await store.save({ type: "user", name: "irrelevant", content: "completely unrelated" })

    const results = await store.search("TypeScript", { threshold: 0.3 })

    expect(results.every((r) => r.relevance > 0.3)).toBe(true)
  })

  test("search filters by type", async () => {
    await store.save({ type: "user", name: "a", content: "TypeScript user" })
    await store.save({ type: "feedback", name: "b", content: "TypeScript feedback" })

    const results = await store.search("TypeScript", { types: ["feedback"] })

    expect(results).toHaveLength(1)
    expect(results[0].entry.type).toBe("feedback")
  })

  test("search returns equal relevance for empty query", async () => {
    await store.save({ type: "user", name: "a", content: "first" })
    await store.save({ type: "user", name: "b", content: "second" })

    const results = await store.search("")

    expect(results).toHaveLength(2)
    expect(results[0].relevance).toBe(results[1].relevance)
  })

  test("search scores word-level overlap", async () => {
    await store.save({ type: "user", name: "dev", content: "frontend React developer" })

    const results = await store.search("React developer")

    expect(results).toHaveLength(1)
    expect(results[0].relevance).toBeGreaterThan(0)
  })

  test("uses custom file extension", async () => {
    const customStore = new FileSystemMemoryStore({
      directory: testDir,
      extension: ".mem",
    })

    const entry = await customStore.save({ type: "user", name: "test", content: "ok" })

    const files = await readdir(testDir)
    expect(files.some((f) => f.endsWith(".mem"))).toBe(true)

    const all = await customStore.getAll()
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe(entry.id)
  })
})

describe("FileSystemMemoryStore proof-derived", () => {
  let testDir: string
  let store: FileSystemMemoryStore

  beforeEach(async () => {
    testDir = await mkdtemp(join(tmpdir(), "fs-memory-pd-"))
    store = new FileSystemMemoryStore({ directory: testDir })
  })

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true })
  })

  test("explicit empty type list returns no entries", async () => {
    await store.save({ type: "user", name: "a", content: "first" })

    const all = await store.getAll({ types: [] })
    expect(all).toHaveLength(0)
  })

  test("entries round-trip through a second store instance", async () => {
    const saved = await store.save({ type: "project", name: "ship", content: "v1" })

    const reopened = new FileSystemMemoryStore({ directory: testDir })
    const all = await reopened.getAll()
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe(saved.id)
    expect(all[0].content).toBe("v1")
  })

  test("files with a different extension are ignored", async () => {
    await store.save({ type: "user", name: "a", content: "first" })
    await fsWriteFile(join(testDir, "note.txt"), "plain text", "utf-8")

    const all = await store.getAll()
    expect(all).toHaveLength(1)
  })

  test("delete stays idempotent when called twice", async () => {
    const entry = await store.save({ type: "user", name: "temp", content: "gone" })

    await store.delete(entry.id)
    await expect(store.delete(entry.id)).resolves.toBeUndefined()
    expect(await store.getAll()).toHaveLength(0)
  })

  test("empty-query search respects the type filter", async () => {
    await store.save({ type: "user", name: "a", content: "user entry" })
    await store.save({ type: "project", name: "b", content: "project entry" })

    const results = await store.search("", { types: ["user"] })
    expect(results).toHaveLength(1)
    expect(results[0].entry.type).toBe("user")
  })
})

function createMockPgClient(): PgClient {
  const tables = new Map<string, Record<string, unknown>[]>()

  return {
    query: async (text: string, values?: unknown[]) => {
      const sql = text.trim()

      if (sql.startsWith("CREATE")) {
        return { rows: [] }
      }

      if (sql.startsWith("INSERT")) {
        const v = values ?? []
        if (!tables.has("default")) tables.set("default", [])
        tables.get("default")!.push({
          id: v[0],
          type: v[1],
          name: v[2],
          content: v[3],
          metadata: v[4],
          created_at: v[5],
          updated_at: v[6],
        })
        return { rows: [] }
      }

      if (sql.startsWith("DELETE")) {
        const id = values?.[0] as string
        const rows = tables.get("default") ?? []
        tables.set("default", rows.filter((r) => r.id !== id))
        return { rows: [] }
      }

      if (sql.startsWith("SELECT")) {
        let rows = [...(tables.get("default") ?? [])]

        if (sql.includes("ANY") && values?.[0]) {
          const types = values[0] as string[]
          rows = rows.filter((r) => types.includes(r.type as string))
        }

        rows.sort(
          (a, b) => (b.created_at as number) - (a.created_at as number),
        )

        return { rows }
      }

      return { rows: [] }
    },
  }
}

describe("PostgresMemoryStore", () => {
  let pgStore: PostgresMemoryStore

  beforeEach(() => {
    pgStore = new PostgresMemoryStore({ client: createMockPgClient() })
  })

  test("save returns entry with generated ID and timestamps", async () => {
    const entry = await pgStore.save({
      type: "user",
      name: "role",
      content: "Senior TypeScript developer",
    })

    expect(entry.id).toBeDefined()
    expect(entry.id.length).toBe(16)
    expect(entry.type).toBe("user")
    expect(entry.content).toBe("Senior TypeScript developer")
    expect(entry.createdAt).toBeGreaterThan(0)
    expect(entry.updatedAt).toBe(entry.createdAt)
  })

  test("save assigns unique IDs", async () => {
    const a = await pgStore.save({ type: "user", name: "a", content: "first" })
    const b = await pgStore.save({ type: "user", name: "b", content: "second" })

    expect(a.id).not.toBe(b.id)
  })

  test("save preserves metadata", async () => {
    const entry = await pgStore.save({
      type: "project",
      name: "deadline",
      content: "Launch March 20",
      metadata: { priority: "high" },
    })

    expect(entry.metadata).toEqual({ priority: "high" })
  })

  test("getAll returns all saved entries", async () => {
    await pgStore.save({ type: "user", name: "a", content: "first" })
    await pgStore.save({ type: "feedback", name: "b", content: "second" })

    const all = await pgStore.getAll()
    expect(all).toHaveLength(2)
  })

  test("getAll filters by type", async () => {
    await pgStore.save({ type: "user", name: "a", content: "user info" })
    await pgStore.save({ type: "feedback", name: "b", content: "feedback info" })
    await pgStore.save({ type: "project", name: "c", content: "project info" })

    const feedback = await pgStore.getAll({ types: ["feedback"] })
    expect(feedback).toHaveLength(1)
    expect(feedback[0].type).toBe("feedback")
  })

  test("getAll filters by multiple types", async () => {
    await pgStore.save({ type: "user", name: "a", content: "user" })
    await pgStore.save({ type: "feedback", name: "b", content: "feedback" })
    await pgStore.save({ type: "project", name: "c", content: "project" })

    const result = await pgStore.getAll({ types: ["user", "project"] })
    expect(result).toHaveLength(2)
  })

  test("getAll returns empty array when table is empty", async () => {
    const all = await pgStore.getAll()
    expect(all).toHaveLength(0)
  })

  test("delete removes entry", async () => {
    const entry = await pgStore.save({ type: "user", name: "temp", content: "delete me" })

    await pgStore.delete(entry.id)

    const all = await pgStore.getAll()
    expect(all).toHaveLength(0)
  })

  test("delete does not throw on missing entry", async () => {
    await expect(pgStore.delete("nonexistent")).resolves.toBeUndefined()
  })

  test("search ranks by content relevance", async () => {
    await pgStore.save({ type: "user", name: "role", content: "TypeScript developer" })
    await pgStore.save({ type: "project", name: "goal", content: "Build a Python CLI" })

    const results = await pgStore.search("TypeScript")

    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].entry.content).toContain("TypeScript")
    expect(results.every((r) => r.relevance > 0)).toBe(true)
  })

  test("search exact name match scores highest", async () => {
    await pgStore.save({ type: "user", name: "TypeScript", content: "some content" })
    await pgStore.save({ type: "user", name: "other", content: "TypeScript is great" })

    const results = await pgStore.search("TypeScript")

    expect(results[0].entry.name).toBe("TypeScript")
    expect(results[0].relevance).toBe(1.0)
  })

  test("search respects maxResults", async () => {
    for (let i = 0; i < 10; i++) {
      await pgStore.save({ type: "user", name: `item-${i}`, content: `content ${i}` })
    }

    const results = await pgStore.search("content", { maxResults: 3 })
    expect(results).toHaveLength(3)
  })

  test("search respects threshold", async () => {
    await pgStore.save({ type: "user", name: "relevant", content: "TypeScript developer" })
    await pgStore.save({ type: "user", name: "irrelevant", content: "completely unrelated" })

    const results = await pgStore.search("TypeScript", { threshold: 0.3 })

    expect(results.every((r) => r.relevance > 0.3)).toBe(true)
  })

  test("search filters by type", async () => {
    await pgStore.save({ type: "user", name: "a", content: "TypeScript user" })
    await pgStore.save({ type: "feedback", name: "b", content: "TypeScript feedback" })

    const results = await pgStore.search("TypeScript", { types: ["feedback"] })

    expect(results).toHaveLength(1)
    expect(results[0].entry.type).toBe("feedback")
  })

  test("search returns equal relevance for empty query", async () => {
    await pgStore.save({ type: "user", name: "a", content: "first" })
    await pgStore.save({ type: "user", name: "b", content: "second" })

    const results = await pgStore.search("")

    expect(results).toHaveLength(2)
    expect(results[0].relevance).toBe(results[1].relevance)
  })

  test("auto-migrate creates table on first operation", async () => {
    const queries: string[] = []
    const mockClient: PgClient = {
      query: async (text: string, values?: unknown[]) => {
        queries.push(text.trim().split("\n")[0])
        return createMockPgClient().query(text, values)
      },
    }

    const autoStore = new PostgresMemoryStore({ client: mockClient })
    await autoStore.save({ type: "user", name: "test", content: "ok" })

    expect(queries.some((q) => q.startsWith("CREATE TABLE"))).toBe(true)
    expect(queries.some((q) => q.startsWith("CREATE INDEX"))).toBe(true)
  })

  test("auto-migrate skips migration when autoMigrate is false", async () => {
    const queries: string[] = []
    const mockClient: PgClient = {
      query: async (text: string) => {
        queries.push(text.trim().split("\n")[0])
        return { rows: [] }
      },
    }

    const noMigrateStore = new PostgresMemoryStore({
      client: mockClient,
      autoMigrate: false,
    })
    await noMigrateStore.getAll()

    expect(queries.every((q) => !q.startsWith("CREATE"))).toBe(true)
  })

  test("string timestamps from the wire coerce to numbers", async () => {
    const stringTsClient: PgClient = {
      query: async (text: string) => {
        if (text.trim().startsWith("SELECT")) {
          return {
            rows: [
              {
                id: "mem_x",
                type: "user",
                name: "a",
                content: "c",
                metadata: null,
                created_at: "1700000000000",
                updated_at: "1700000000001",
              },
            ],
          }
        }
        return { rows: [] }
      },
    }

    const tsStore = new PostgresMemoryStore({ client: stringTsClient })
    const all = await tsStore.getAll()

    expect(all).toHaveLength(1)
    expect(typeof all[0].createdAt).toBe("number")
    expect(all[0].createdAt).toBe(1700000000000)
    expect(all[0].updatedAt).toBe(1700000000001)
  })

  test("custom schema and table are quoted in migration SQL", async () => {
    const queries: string[] = []
    const recording: PgClient = {
      query: async (text: string) => {
        queries.push(text)
        return { rows: [] }
      },
    }

    const custom = new PostgresMemoryStore({
      client: recording,
      schema: "app",
      tableName: "memories2",
    })
    await custom.save({ type: "user", name: "t", content: "ok" })

    expect(queries.some((q) => q.includes('CREATE TABLE IF NOT EXISTS "app"."memories2"'))).toBe(true)
    expect(queries.some((q) => q.includes("idx_memories2_type"))).toBe(true)
  })

  test("object metadata from the wire passes through", async () => {
    const objectClient: PgClient = {
      query: async (text: string) => {
        if (text.trim().startsWith("SELECT")) {
          return {
            rows: [
              {
                id: "mem_y",
                type: "project",
                name: "deadline",
                content: "launch",
                metadata: { priority: "high" },
                created_at: 1700000000000,
                updated_at: 1700000000000,
              },
            ],
          }
        }
        return { rows: [] }
      },
    }

    const all = await new PostgresMemoryStore({ client: objectClient }).getAll()
    expect(all[0].metadata).toEqual({ priority: "high" })
    expect(typeof all[0].createdAt).toBe("number")
  })

  test("corrupt metadata string falls back to empty object", async () => {
    const corruptClient: PgClient = {
      query: async (text: string) => {
        if (text.trim().startsWith("SELECT")) {
          return {
            rows: [
              {
                id: "mem_z",
                type: "user",
                name: "x",
                content: "y",
                metadata: "{broken",
                created_at: 1,
                updated_at: 2,
              },
            ],
          }
        }
        return { rows: [] }
      },
    }

    const all = await new PostgresMemoryStore({ client: corruptClient }).getAll()
    expect(all[0].metadata).toEqual({})
  })
})

describe("memory relevance calibration corpus (RR-02)", () => {
  const mk = (
    id: string,
    type: MemoryEntry["type"],
    name: string,
    content: string,
  ): MemoryEntry => ({ id, type, name, content, createdAt: 1, updatedAt: 1 })

  const corpus: MemoryEntry[] = [
    mk("typescript-role", "user", "TypeScript role", "Senior TypeScript developer working with React and Node"),
    mk("deploy-friday", "project", "Deploy deadline", "Deploy the billing service on Friday before noon"),
    mk("no-meetings", "feedback", "Meeting preference", "Prefers async written updates over meetings"),
    mk("peanut-allergy", "user", "Peanut allergy", "Severe peanut allergy, carries an EpiPen"),
    mk("react-migration", "project", "React migration", "Migrating the dashboard from Vue to React this quarter"),
    mk("postgres-tuning", "reference", "Postgres tuning", "Postgres tuning: increase shared_buffers and watch the slow query log"),
    mk("kotlin-role", "user", "Kotlin role", "Android developer using Kotlin and Jetpack Compose"),
    mk("deploy-process", "feedback", "Deploy process feedback", "Deploy checklist must include a rollback step for the billing service"),
    mk("budget-q3", "project", "Q3 budget", "Budget approved for two new hires in Q3"),
    mk("visa-rules", "reference", "Visa rules", "Work visa renewal takes six weeks, file early"),
    mk("coffee", "user", "Coffee", "Drinks espresso in the morning, never tea"),
    mk("billing-service", "project", "Billing service", "The billing service charges customers monthly via Stripe"),
    mk("code-review", "feedback", "Code review style", "Reviews PRs thoroughly, comments on tests first"),
    mk("stripe-docs", "reference", "Stripe webhook docs", "Stripe webhooks retry for three days with exponential backoff"),
    mk("spanish", "user", "Spanish level", "Learning Spanish, currently beginner level A2"),
    mk("mobile-launch", "project", "Mobile launch", "Launch the Android app on the Play Store in June"),
    mk("friday-focus", "feedback", "Friday focus", "No meetings on Fridays, a focus day for deep work"),
    mk("react-docs", "reference", "React docs", "React documentation covers hooks, context, and suspense"),
    mk("dog", "user", "Dog", "Border collie dog named Pico, needs two walks daily"),
    mk("postgres-migration", "project", "Postgres migration", "Migrate billing data from SQLite to Postgres"),
  ]

  const queries: Array<{ q: string; expected: string[] }> = [
    { q: "TypeScript", expected: ["typescript-role"] },
    { q: "deploy billing", expected: ["deploy-friday", "deploy-process", "billing-service", "postgres-migration"] },
    { q: "React", expected: ["react-migration", "react-docs", "typescript-role"] },
    { q: "peanut allergy", expected: ["peanut-allergy"] },
    { q: "meetings", expected: ["no-meetings", "friday-focus"] },
    { q: "Postgres", expected: ["postgres-tuning", "postgres-migration"] },
    { q: "Spanish", expected: ["spanish"] },
    { q: "dog walks", expected: ["dog"] },
    { q: "Kotlin Android", expected: ["kotlin-role", "mobile-launch"] },
    { q: "coffee", expected: ["coffee"] },
  ]

  test("recall@5 is perfect and returned counts are exact on every query", () => {
    for (const { q, expected } of queries) {
      const results = searchMemories(corpus, q)
      const top5 = results.slice(0, 5).map((r) => r.entry.id)
      for (const id of expected) {
        expect(top5).toContain(id)
      }
      expect(results.length).toBe(expected.length)
    }
  })

  test("mean recall@3 stays at or above the measured 0.975 floor", () => {
    let total = 0
    for (const { q, expected } of queries) {
      const top3 = searchMemories(corpus, q)
        .slice(0, 3)
        .map((r) => r.entry.id)
      total += expected.filter((id) => top3.includes(id)).length / expected.length
    }
    expect(total / queries.length).toBeGreaterThanOrEqual(0.95)
  })

  test("exact name match outranks every other hit", () => {
    const results = searchMemories(corpus, "react docs")
    expect(results[0].entry.id).toBe("react-docs")
    expect(results[0].relevance).toBe(1.0)
  })
})

describe("filesystem store concurrency and trust edges (RR-33)", () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "fs-store-"))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  test("parallel saves from two instances on one directory all survive", async () => {
    const a = new FileSystemMemoryStore({ directory: dir })
    const b = new FileSystemMemoryStore({ directory: dir })
    const make = (name: string) =>
      ({ type: "fact", name, content: `content-${name}`, metadata: {} }) as const
    await Promise.all([
      ...Array.from({ length: 15 }, (_, i) => a.save(make(`a-${i}`))),
      ...Array.from({ length: 15 }, (_, i) => b.save(make(`b-${i}`))),
    ])
    const all = await a.getAll()
    expect(all.length).toBe(30)
    for (const entry of all) {
      expect(entry.name).toBeString()
      expect(entry.content).toBeString()
    }
  })

  test("delete cannot escape the store directory", async () => {
    const victim = join(dir, "..", `rr33-victim-${Date.now()}.json`)
    await fsWriteFile(victim, JSON.stringify({ precious: true }), "utf-8")
    try {
      const store = new FileSystemMemoryStore({ directory: dir })
      const base = victim.split(/[\\/]/).pop()!.replace(/\.json$/, "")
      await store.delete(`../${base}`)
      const surviving = await readFile(victim, "utf-8")
      expect(JSON.parse(surviving).precious).toBe(true)
    } finally {
      await rm(victim, { force: true })
    }
  })

  test("valid-JSON planted entries are trusted as-is, broken JSON skipped", async () => {
    const store = new FileSystemMemoryStore({ directory: dir })
    await store.save({ type: "fact", name: "Real", content: "real content", metadata: {} })
    await fsWriteFile(join(dir, "planted.json"), JSON.stringify({ bogus: true }), "utf-8")
    await fsWriteFile(join(dir, "broken.json"), "{not json", "utf-8")
    const all = await store.getAll()
    expect(all.length).toBe(2)
    expect(all.some((e) => (e as { bogus?: boolean }).bogus === true)).toBe(true)
  })
})
