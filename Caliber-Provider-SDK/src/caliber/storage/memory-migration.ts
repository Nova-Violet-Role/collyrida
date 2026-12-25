// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Slug migration pass — re-keys legacy records (stored under raw names)
// to the slug ids the memory tools read by.
import type { StorageBackend } from "./types.js"
import { slugOf } from "../memory/slug.js"

export interface SlugMigrationReport {
  readonly migrated: readonly string[]
  readonly collisions: readonly string[]
  readonly skipped: readonly string[]
}

export async function migrateMemoryIds(
  backend: StorageBackend,
  collection = "memories",
): Promise<SlugMigrationReport> {
  const records = await backend.read(collection)
  const existing = new Set(records.map((r) => r.id))
  const migrated: string[] = []
  const collisions: string[] = []
  const skipped: string[] = []

  for (const record of records) {
    const name = record.name
    if (typeof name !== "string") {
      skipped.push(record.id)
      continue
    }
    const target = slugOf(name)
    if (record.id === target) continue
    if (existing.has(target)) {
      collisions.push(record.id)
      continue
    }
    await backend.write(collection, target, { ...record, id: target })
    await backend.delete(collection, record.id)
    existing.delete(record.id)
    existing.add(target)
    migrated.push(record.id)
  }

  return { migrated, collisions, skipped }
}
