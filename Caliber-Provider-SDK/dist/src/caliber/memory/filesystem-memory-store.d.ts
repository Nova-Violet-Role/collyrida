import type { MemoryStore, MemoryEntry, MemoryFilter, MemorySearchOptions, MemorySearchResult } from "./types.ts";
export interface FileSystemMemoryStoreConfig {
    /** Directory to store memory files. Created automatically if missing. */
    readonly directory: string;
    /** File extension for memory files. Default: ".json" */
    readonly extension?: string;
}
export declare class FileSystemMemoryStore implements MemoryStore {
    private readonly directory;
    private readonly extension;
    private initialized;
    constructor(config: FileSystemMemoryStoreConfig);
    save(entry: Omit<MemoryEntry, "id" | "createdAt" | "updatedAt">): Promise<MemoryEntry>;
    search(query: string, options?: MemorySearchOptions): Promise<readonly MemorySearchResult[]>;
    delete(id: string): Promise<void>;
    getAll(filter?: MemoryFilter): Promise<readonly MemoryEntry[]>;
    private filePath;
    private ensureDirectory;
}
//# sourceMappingURL=filesystem-memory-store.d.ts.map