import type { StorageBackend } from "./types.js";
export interface SlugMigrationReport {
    readonly migrated: readonly string[];
    readonly collisions: readonly string[];
    readonly skipped: readonly string[];
}
export declare function migrateMemoryIds(backend: StorageBackend, collection?: string): Promise<SlugMigrationReport>;
//# sourceMappingURL=memory-migration.d.ts.map