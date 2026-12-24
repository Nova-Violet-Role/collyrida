export interface StorageRecord {
    readonly id: string;
    readonly [key: string]: unknown;
}
export interface StorageBackend {
    read(collection: string, id?: string): Promise<readonly StorageRecord[]>;
    write(collection: string, id: string, data: Record<string, unknown>): Promise<void>;
    delete(collection: string, id: string): Promise<void>;
}
//# sourceMappingURL=types.d.ts.map