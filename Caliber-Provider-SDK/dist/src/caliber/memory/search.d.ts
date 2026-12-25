import type { MemoryEntry, MemorySearchOptions, MemorySearchResult } from "./types.ts";
/**
 * Score, filter, sort, and slice memory entries against a text query.
 * Used by every memory store adapter (and any future one).
 */
export declare function searchMemories(entries: readonly MemoryEntry[], query: string, options?: MemorySearchOptions): readonly MemorySearchResult[];
//# sourceMappingURL=search.d.ts.map