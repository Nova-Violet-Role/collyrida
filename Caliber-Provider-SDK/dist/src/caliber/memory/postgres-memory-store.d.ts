import type { MemoryStore, MemoryEntry, MemoryFilter, MemorySearchOptions, MemorySearchResult } from "./types.ts";
export interface PgClient {
    query<T extends Record<string, unknown> = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{
        rows: T[];
    }>;
}
export interface PostgresMemoryStoreConfig {
    /** pg.Pool or pg.Client instance */
    readonly client: PgClient;
    /** Table name for memory entries. Default: "memories" */
    readonly tableName?: string;
    /** Schema name. Default: "public" */
    readonly schema?: string;
    /** Auto-create table on first use. Default: true */
    readonly autoMigrate?: boolean;
}
export declare class PostgresMemoryStore implements MemoryStore {
    private readonly client;
    private readonly table;
    private readonly rawTableName;
    private readonly autoMigrate;
    private migrated;
    constructor(config: PostgresMemoryStoreConfig);
    save(entry: Omit<MemoryEntry, "id" | "createdAt" | "updatedAt">): Promise<MemoryEntry>;
    search(query: string, options?: MemorySearchOptions): Promise<readonly MemorySearchResult[]>;
    delete(id: string): Promise<void>;
    getAll(filter?: MemoryFilter): Promise<readonly MemoryEntry[]>;
    private fromRow;
    private ensureTable;
}
//# sourceMappingURL=postgres-memory-store.d.ts.map