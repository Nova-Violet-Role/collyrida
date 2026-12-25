// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Tool } from "../src/caliber/tool/types"
import type {
  StorageBackend,
  StorageRecord,
} from "../src/caliber/storage/types"
import {
  MEMORY_SYSTEM_PROMPT,
  MEMORY_TOOL_NAMES,
  createMemoryTools,
} from "../src/caliber/storage/memory-tool"
import {
  TASK_SYSTEM_PROMPT,
  TASK_TOOL_NAME,
  createTaskTool,
} from "../src/caliber/storage/task-tool"
import { migrateMemoryIds } from "../src/caliber/storage/memory-migration"
import { FileSystemStorageBackend } from "../src/caliber/storage/filesystem-backend"

const fakeBackend = (): StorageBackend => {
  const store = new Map<string, Map<string, Record<string, unknown>>>()
  const coll = (name: string): Map<string, Record<string, unknown>> => {
    let m = store.get(name)
    if (m === undefined) {
      m = new Map()
      store.set(name, m)
    }
    return m
  }
  const record = (id: string, data: Record<string, unknown>): StorageRecord => ({
    id,
    ...data,
  })
  return {
    read: async (collection: string, id?: string) => {
      const m = coll(collection)
      if (id === undefined) {
        return [...m].map(([rid, data]) => record(rid, data))
      }
      const data = m.get(id)
      return data === undefined ? [] : [record(id, data)]
    },
    write: async (collection: string, id: string, data: Record<string, unknown>) => {
      coll(collection).set(id, data)
    },
    delete: async (collection: string, id: string) => {
      coll(collection).delete(id)
    },
  }
}

const run = (tool: Tool, args: Record<string, unknown>) =>
  tool.execute(args, { sessionId: "s", agentId: "a", extensions: {} })

const memoryTool = (backend: StorageBackend, name: string): Tool =>
  createMemoryTools(backend).find((t) => t.name === name)!

describe("memory tools", () => {
  test("exposes five tools in order", () => {
    const tools = createMemoryTools(fakeBackend())
    expect(tools.map((t) => t.name)).toEqual([...MEMORY_TOOL_NAMES])
  })

  test("system prompt opens with the memory heading", () => {
    expect(MEMORY_SYSTEM_PROMPT.startsWith("## Memory")).toBe(true)
  })

  test("list reports an empty store", async () => {
    const result = await run(memoryTool(fakeBackend(), "memory_list"), {})
    expect(result).toEqual({
      success: true,
      content: "No memories stored yet.",
    })
  })

  test("list formats stored records", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "role", {
      name: "Role",
      content: "Writes code",
      type: "user",
    })
    const result = await run(memoryTool(backend, "memory_list"), {})
    expect(result).toEqual({
      success: true,
      content: "### Role [user]\nWrites code",
    })
  })

  test("create stores under the slugged id", async () => {
    const backend = fakeBackend()
    const result = await run(memoryTool(backend, "memory_create"), {
      name: "My Role",
      content: "Writes code",
      type: "project",
    })
    expect(result).toEqual({
      success: true,
      content: 'Memory "My Role" created.',
    })
    expect(await backend.read("memories", "my-role")).toEqual([
      { id: "my-role", name: "My Role", content: "Writes code", type: "project" },
    ])
  })

  test("create defaults the type to user", async () => {
    const backend = fakeBackend()
    await run(memoryTool(backend, "memory_create"), {
      name: "Role",
      content: "Writes code",
    })
    expect(await backend.read("memories", "role")).toEqual([
      { id: "role", name: "Role", content: "Writes code", type: "user" },
    ])
  })

  test("read finds by name through the slug", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "my-role", {
      name: "My Role",
      content: "Writes code",
      type: "user",
    })
    const result = await run(memoryTool(backend, "memory_read"), {
      name: "My Role",
    })
    expect(result).toEqual({
      success: true,
      content: "[user] My Role\n\nWrites code",
    })
  })

  test("read misses unknown memories", async () => {
    const result = await run(memoryTool(fakeBackend(), "memory_read"), {
      name: "nope",
    })
    expect(result).toEqual({
      success: false,
      content: 'Memory "nope" not found.',
    })
  })

  test("update replaces text", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "role", {
      name: "Role",
      content: "Writes code",
      type: "user",
    })
    const result = await run(memoryTool(backend, "memory_update"), {
      name: "Role",
      old_str: "code",
      new_str: "tests",
    })
    expect(result).toEqual({
      success: true,
      content: 'Memory "Role" updated.',
    })
    expect(await backend.read("memories", "role")).toEqual([
      { id: "role", name: "Role", content: "Writes tests", type: "user" },
    ])
  })

  test("update misses unknown memories", async () => {
    const result = await run(memoryTool(fakeBackend(), "memory_update"), {
      name: "nope",
      old_str: "a",
      new_str: "b",
    })
    expect(result).toEqual({
      success: false,
      content: 'Memory "nope" not found.',
    })
  })

  test("update misses absent text", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "role", {
      name: "Role",
      content: "Writes code",
      type: "user",
    })
    const result = await run(memoryTool(backend, "memory_update"), {
      name: "Role",
      old_str: "missing",
      new_str: "b",
    })
    expect(result).toEqual({
      success: false,
      content: 'old_str not found in memory "Role".',
    })
  })

  test("delete removes the memory", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "a", { name: "A", content: "x", type: "user" })
    await backend.write("memories", "b", { name: "B", content: "y", type: "user" })
    const result = await run(memoryTool(backend, "memory_delete"), { name: "A" })
    expect(result).toEqual({ success: true, content: 'Memory "A" deleted.' })
    expect(await backend.read("memories", "a")).toEqual([])
    expect(await backend.read("memories", "b")).toHaveLength(1)
  })

  test("delete misses unknown memories", async () => {
    const result = await run(memoryTool(fakeBackend(), "memory_delete"), {
      name: "nope",
    })
    expect(result).toEqual({
      success: false,
      content: 'Memory "nope" not found.',
    })
  })

  test("round trip under a multi-word name", async () => {
    const backend = fakeBackend()
    await run(memoryTool(backend, "memory_create"), {
      name: "My Role",
      content: "Writes code",
    })
    const read = await run(memoryTool(backend, "memory_read"), {
      name: "My Role",
    })
    expect(read.success).toBe(true)
    await run(memoryTool(backend, "memory_update"), {
      name: "My Role",
      old_str: "code",
      new_str: "tests",
    })
    const reread = await run(memoryTool(backend, "memory_read"), {
      name: "My Role",
    })
    expect(reread).toEqual({
      success: true,
      content: "[user] My Role\n\nWrites tests",
    })
    await run(memoryTool(backend, "memory_delete"), { name: "My Role" })
    const gone = await run(memoryTool(backend, "memory_read"), {
      name: "My Role",
    })
    expect(gone.success).toBe(false)
  })
})

describe("task tool", () => {
  test("carries the task name", () => {
    expect(TASK_TOOL_NAME).toBe("task")
    expect(createTaskTool(fakeBackend()).name).toBe("task")
  })

  test("system prompt opens with the planning heading", () => {
    expect(TASK_SYSTEM_PROMPT.startsWith("## Planning")).toBe(true)
  })

  test("create requires a title", async () => {
    const result = await run(createTaskTool(fakeBackend()), {
      command: "create",
    })
    expect(result).toEqual({
      success: false,
      content: "title is required for create.",
    })
  })

  test("create writes a plan and waits for approval", async () => {
    const backend = fakeBackend()
    const result = await run(createTaskTool(backend), {
      command: "create",
      title: "Ship",
      steps: ["code", "test"],
    })
    expect(result).toEqual({
      success: true,
      content: 'Plan "Ship" created:\n1. code\n2. test\n\nWaiting for user approval.',
    })
    const records = await backend.read("tasks")
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ title: "Ship", status: "pending" })
  })

  test("create without steps writes a simple task", async () => {
    const result = await run(createTaskTool(fakeBackend()), {
      command: "create",
      title: "Tidy",
    })
    expect(result).toEqual({ success: true, content: 'Task "Tidy" created.' })
  })

  test("list reports no tasks", async () => {
    const result = await run(createTaskTool(fakeBackend()), { command: "list" })
    expect(result).toEqual({ success: true, content: "No tasks." })
  })

  test("list shows progress counts", async () => {
    const backend = fakeBackend()
    await backend.write("tasks", "t1", {
      title: "Ship",
      status: "in_progress",
      steps: [
        { index: 0, text: "code", status: "completed" },
        { index: 1, text: "test", status: "pending" },
      ],
    })
    const result = await run(createTaskTool(backend), { command: "list" })
    expect(result).toEqual({
      success: true,
      content: "Tasks:\n- [in_progress] Ship [1/2] (id: t1)",
    })
  })

  test("update requires id and status", async () => {
    const result = await run(createTaskTool(fakeBackend()), {
      command: "update",
      id: "t1",
    })
    expect(result).toEqual({
      success: false,
      content: "id and status are required for update.",
    })
  })

  test("update applies the status", async () => {
    const backend = fakeBackend()
    await backend.write("tasks", "t1", { title: "Ship", status: "pending" })
    const result = await run(createTaskTool(backend), {
      command: "update",
      id: "t1",
      status: "completed",
    })
    expect(result).toEqual({
      success: true,
      content: 'Task "t1" updated to completed.',
    })
    expect(await backend.read("tasks", "t1")).toMatchObject([
      { id: "t1", status: "completed" },
    ])
  })

  test("update misses unknown tasks", async () => {
    const result = await run(createTaskTool(fakeBackend()), {
      command: "update",
      id: "x",
      status: "completed",
    })
    expect(result).toEqual({ success: false, content: 'Task "x" not found.' })
  })

  test("delete requires an id", async () => {
    const result = await run(createTaskTool(fakeBackend()), {
      command: "delete",
    })
    expect(result).toEqual({
      success: false,
      content: "id is required for delete.",
    })
  })

  test("delete removes the task", async () => {
    const backend = fakeBackend()
    await backend.write("tasks", "t1", { title: "Ship", status: "pending" })
    const result = await run(createTaskTool(backend), {
      command: "delete",
      id: "t1",
    })
    expect(result).toEqual({ success: true, content: 'Task "t1" deleted.' })
    expect(await backend.read("tasks", "t1")).toEqual([])
  })

  test("unknown commands fail named", async () => {
    const result = await run(createTaskTool(fakeBackend()), {
      command: "frobnicate",
    })
    expect(result).toEqual({
      success: false,
      content: "Unknown command: frobnicate",
    })
  })
})

describe("slug migration pass (RR-03)", () => {
  test("legacy raw-name record migrates to its slug id", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "My Role", {
      name: "My Role",
      content: "legacy content",
      type: "user",
    })

    const report = await migrateMemoryIds(backend)

    expect(report.migrated).toEqual(["My Role"])
    expect(report.collisions).toEqual([])
    const migrated = await backend.read("memories", "my-role")
    expect(migrated).toHaveLength(1)
    expect(migrated[0].content).toBe("legacy content")
    expect(await backend.read("memories", "My Role")).toHaveLength(0)
  })

  test("already-slug record is left untouched", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "my-role", {
      name: "My Role",
      content: "current content",
      type: "user",
    })

    const report = await migrateMemoryIds(backend)

    expect(report.migrated).toEqual([])
    expect(report.collisions).toEqual([])
    const records = await backend.read("memories", "my-role")
    expect(records[0].content).toBe("current content")
  })

  test("collision with an existing slug record skips without overwriting", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "My Role", {
      name: "My Role",
      content: "legacy content",
      type: "user",
    })
    await backend.write("memories", "my-role", {
      name: "My Role",
      content: "current content",
      type: "user",
    })

    const report = await migrateMemoryIds(backend)

    expect(report.migrated).toEqual([])
    expect(report.collisions).toEqual(["My Role"])
    const slugRecord = await backend.read("memories", "my-role")
    expect(slugRecord[0].content).toBe("current content")
    const legacy = await backend.read("memories", "My Role")
    expect(legacy[0].content).toBe("legacy content")
  })

  test("record without a string name is skipped intact", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "orphan", { content: "no name here" })

    const report = await migrateMemoryIds(backend)

    expect(report.migrated).toEqual([])
    expect(report.skipped).toEqual(["orphan"])
    expect(await backend.read("memories", "orphan")).toHaveLength(1)
  })

  test("migrated record becomes readable through the memory tools", async () => {
    const backend = fakeBackend()
    await backend.write("memories", "Coffee Order", {
      name: "Coffee Order",
      content: "oat milk latte",
      type: "user",
    })

    await migrateMemoryIds(backend)
    const result = await run(memoryTool(backend, "memory_read"), {
      name: "Coffee Order",
    })

    expect(result.success).toBe(true)
    expect(result.content).toContain("oat milk latte")
  })
})

describe("FileSystemStorageBackend over real disk (RR-05)", () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "fs-storage-"))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  test("memory tools round-trip create/read/update/delete on disk", async () => {
    const backend = new FileSystemStorageBackend({ directory: dir })

    const created = await run(memoryTool(backend, "memory_create"), {
      name: "Coffee Order",
      content: "oat milk latte",
      type: "user",
    })
    expect(created.success).toBe(true)

    const read = await run(memoryTool(backend, "memory_read"), {
      name: "Coffee Order",
    })
    expect(read.success).toBe(true)
    expect(read.content).toContain("oat milk latte")

    const updated = await run(memoryTool(backend, "memory_update"), {
      name: "Coffee Order",
      old_str: "oat",
      new_str: "soy",
    })
    expect(updated.success).toBe(true)

    const reread = await run(memoryTool(backend, "memory_read"), {
      name: "Coffee Order",
    })
    expect(reread.content).toContain("soy milk latte")

    const deleted = await run(memoryTool(backend, "memory_delete"), {
      name: "Coffee Order",
    })
    expect(deleted.success).toBe(true)

    const missing = await run(memoryTool(backend, "memory_read"), {
      name: "Coffee Order",
    })
    expect(missing.success).toBe(false)
  })

  test("records persist across backend instances on the same directory", async () => {
    const first = new FileSystemStorageBackend({ directory: dir })
    await run(memoryTool(first, "memory_create"), {
      name: "Ship Notes",
      content: "release on friday",
    })

    const second = new FileSystemStorageBackend({ directory: dir })
    const list = await run(memoryTool(second, "memory_list"), {})
    expect(list.success).toBe(true)
    expect(list.content).toContain("release on friday")
  })

  test("task tool runs over the filesystem backend", async () => {
    const backend = new FileSystemStorageBackend({ directory: dir })
    const task = createTaskTool(backend)

    const created = await run(task, {
      command: "create",
      title: "Ship",
      steps: ["code", "test"],
    })
    expect(created.success).toBe(true)

    const listed = await run(task, { command: "list" })
    expect(listed.success).toBe(true)
    expect(listed.content).toContain("Ship")

    const records = await backend.read("tasks")
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ title: "Ship", status: "pending" })
  })

  test("legacy ids with spaces round-trip through direct backend calls", async () => {
    const backend = new FileSystemStorageBackend({ directory: dir })
    await backend.write("memories", "My Role", {
      name: "My Role",
      content: "legacy",
      type: "user",
    })

    const one = await backend.read("memories", "My Role")
    expect(one).toHaveLength(1)
    expect(one[0].content).toBe("legacy")

    const all = await backend.read("memories")
    expect(all).toHaveLength(1)

    await backend.delete("memories", "My Role")
    expect(await backend.read("memories", "My Role")).toHaveLength(0)
  })

  test("delete of a missing id resolves", async () => {
    const backend = new FileSystemStorageBackend({ directory: dir })
    await expect(backend.delete("memories", "nope")).resolves.toBeUndefined()
  })
})
