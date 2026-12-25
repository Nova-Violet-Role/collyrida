// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// File system memory store — each entry is a JSON file on disk
import { readdir, readFile, writeFile, unlink, mkdir } from "node:fs/promises"
import { join, basename } from "node:path"
import { generateMemoryId } from "./utils.js"
import { searchMemories } from "./search.js"
import { wrapError } from "../errors.js"
import type {
  MemoryStore,
  MemoryEntry,
  MemoryFilter,
  MemorySearchOptions,
  MemorySearchResult,
} from "./types.js"

export interface FileSystemMemoryStoreConfig {
  /** Directory to store memory files. Created automatically if missing. */
  readonly directory: string
  /** File extension for memory files. Default: ".json" */
  readonly extension?: string
}

const DEFAULT_EXTENSION = ".json"

export class FileSystemMemoryStore implements MemoryStore {
  private readonly directory: string
  private readonly extension: string
  private initialized = false

  constructor(config: FileSystemMemoryStoreConfig) {
    this.directory = config.directory
    this.extension = config.extension ?? DEFAULT_EXTENSION
  }

  async save(
    entry: Omit<MemoryEntry, "id" | "createdAt" | "updatedAt">,
  ): Promise<MemoryEntry> {
    await this.ensureDirectory()

    const now = Date.now()
    const full: MemoryEntry = {
      ...entry,
      id: generateMemoryId(),
      createdAt: now,
      updatedAt: now,
    }

    await writeFile(this.filePath(full.id), JSON.stringify(full, null, 2), "utf-8")
    return full
  }

  async search(
    query: string,
    options?: MemorySearchOptions,
  ): Promise<readonly MemorySearchResult[]> {
    const entries = await this.getAll(options)
    return searchMemories(entries, query, options)
  }

  async delete(id: string): Promise<void> {
    try {
      await unlink(this.filePath(id))
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw wrapError("Failed to delete memory file", err)
      }
      // File already gone — idempotent delete
    }
  }

  async getAll(filter?: MemoryFilter): Promise<readonly MemoryEntry[]> {
    await this.ensureDirectory()

    let files: string[]
    try {
      files = await readdir(this.directory)
    } catch {
      return []
    }

    const entries: MemoryEntry[] = []

    for (const file of files) {
      if (!file.endsWith(this.extension)) continue

      try {
        const raw = await readFile(join(this.directory, file), "utf-8")
        const entry: MemoryEntry = JSON.parse(raw)

        if (filter?.types && !filter.types.includes(entry.type)) continue
        entries.push(entry)
      } catch {
        // Skip malformed files
        continue
      }
    }

    return entries
  }

  private filePath(id: string): string {
    // Ids arrive from callers (delete); keep every path inside the directory.
    return join(this.directory, `${basename(id)}${this.extension}`)
  }

  private async ensureDirectory(): Promise<void> {
    if (this.initialized) return
    this.initialized = true
    await mkdir(this.directory, { recursive: true })
  }
}
