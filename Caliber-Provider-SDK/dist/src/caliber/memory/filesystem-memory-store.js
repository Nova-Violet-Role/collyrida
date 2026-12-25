// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// File system memory store — each entry is a JSON file on disk
import { readdir, readFile, writeFile, unlink, mkdir } from "node:fs/promises";
import { join, basename } from "node:path";
import { generateMemoryId } from "./utils.js";
import { searchMemories } from "./search.js";
import { wrapError } from "../errors.js";
const DEFAULT_EXTENSION = ".json";
export class FileSystemMemoryStore {
    directory;
    extension;
    initialized = false;
    constructor(config) {
        this.directory = config.directory;
        this.extension = config.extension ?? DEFAULT_EXTENSION;
    }
    async save(entry) {
        await this.ensureDirectory();
        const now = Date.now();
        const full = {
            ...entry,
            id: generateMemoryId(),
            createdAt: now,
            updatedAt: now,
        };
        await writeFile(this.filePath(full.id), JSON.stringify(full, null, 2), "utf-8");
        return full;
    }
    async search(query, options) {
        const entries = await this.getAll(options);
        return searchMemories(entries, query, options);
    }
    async delete(id) {
        try {
            await unlink(this.filePath(id));
        }
        catch (err) {
            if (err.code !== "ENOENT") {
                throw wrapError("Failed to delete memory file", err);
            }
            // File already gone — idempotent delete
        }
    }
    async getAll(filter) {
        await this.ensureDirectory();
        let files;
        try {
            files = await readdir(this.directory);
        }
        catch {
            return [];
        }
        const entries = [];
        for (const file of files) {
            if (!file.endsWith(this.extension))
                continue;
            try {
                const raw = await readFile(join(this.directory, file), "utf-8");
                const entry = JSON.parse(raw);
                if (filter?.types && !filter.types.includes(entry.type))
                    continue;
                entries.push(entry);
            }
            catch {
                // Skip malformed files
                continue;
            }
        }
        return entries;
    }
    filePath(id) {
        // Ids arrive from callers (delete); keep every path inside the directory.
        return join(this.directory, `${basename(id)}${this.extension}`);
    }
    async ensureDirectory() {
        if (this.initialized)
            return;
        this.initialized = true;
        await mkdir(this.directory, { recursive: true });
    }
}
//# sourceMappingURL=filesystem-memory-store.js.map