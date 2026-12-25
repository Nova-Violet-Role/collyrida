// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// FileSystemStorageBackend — StorageBackend over JSON files on disk.
// One directory per collection, one file per record id (URI-encoded).
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { wrapError } from "../errors.js"
import type { StorageBackend, StorageRecord } from "./types.js"

export interface FileSystemStorageBackendConfig {
  readonly directory: string
}

export class FileSystemStorageBackend implements StorageBackend {
  private readonly directory: string

  constructor(config: FileSystemStorageBackendConfig) {
    this.directory = config.directory
  }

  private collectionDir(collection: string): string {
    return join(this.directory, encodeURIComponent(collection))
  }

  private recordPath(collection: string, id: string): string {
    return join(this.collectionDir(collection), `${encodeURIComponent(id)}.json`)
  }

  async read(
    collection: string,
    id?: string,
  ): Promise<readonly StorageRecord[]> {
    if (id !== undefined) {
      try {
        const raw = await readFile(this.recordPath(collection, id), "utf-8")
        return [{ ...(JSON.parse(raw) as Record<string, unknown>), id }]
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return []
        throw wrapError(`Failed to read ${collection}/${id}`, err)
      }
    }

    let files: string[]
    try {
      files = await readdir(this.collectionDir(collection))
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return []
      throw wrapError(`Failed to list ${collection}`, err)
    }

    const records: StorageRecord[] = []
    for (const file of files.sort()) {
      if (!file.endsWith(".json")) continue
      try {
        const raw = await readFile(
          join(this.collectionDir(collection), file),
          "utf-8",
        )
        const data = JSON.parse(raw) as Record<string, unknown>
        records.push({
          ...data,
          id: decodeURIComponent(file.slice(0, -".json".length)),
        })
      } catch {
        // Skip malformed files
      }
    }
    return records
  }

  async write(
    collection: string,
    id: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await mkdir(this.collectionDir(collection), { recursive: true })
      const { id: _ignored, ...rest } = data
      await writeFile(
        this.recordPath(collection, id),
        JSON.stringify({ ...rest, id }, null, 2),
        "utf-8",
      )
    } catch (err) {
      throw wrapError(`Failed to write ${collection}/${id}`, err)
    }
  }

  async delete(collection: string, id: string): Promise<void> {
    try {
      await unlink(this.recordPath(collection, id))
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw wrapError(`Failed to delete ${collection}/${id}`, err)
      }
    }
  }
}
