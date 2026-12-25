import type { Tool } from "../tool/types.ts";
import type { StorageBackend } from "./types.ts";
export declare const MEMORY_SYSTEM_PROMPT: string;
export declare const MEMORY_TOOL_NAMES: readonly ["memory_list", "memory_read", "memory_create", "memory_update", "memory_delete"];
export declare function createMemoryTools(backend: StorageBackend): readonly Tool[];
//# sourceMappingURL=memory-tool.d.ts.map