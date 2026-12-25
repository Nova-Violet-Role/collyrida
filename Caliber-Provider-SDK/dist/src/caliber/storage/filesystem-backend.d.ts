import type { StorageBackend, StorageRecord } from "./types.ts";
export interface FileSystemStorageBackendConfig {
    readonly directory: string;
}
export declare class FileSystemStorageBackend implements StorageBackend {
    private readonly directory;
    constructor(config: FileSystemStorageBackendConfig);
    private collectionDir;
    private recordPath;
    read(collection: string, id?: string): Promise<readonly StorageRecord[]>;
    write(collection: string, id: string, data: Record<string, unknown>): Promise<void>;
    delete(collection: string, id: string): Promise<void>;
}
//# sourceMappingURL=filesystem-backend.d.ts.map