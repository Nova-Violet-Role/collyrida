import { HookEvent } from "./types.js";
import type { Hook, HookManager, HookPayloadMap, HookResult } from "./types.js";
export declare class DefaultHookManager implements HookManager {
    private readonly hooksByName;
    private readonly hooksByEvent;
    register<E extends HookEvent>(hook: Hook<E>): void;
    unregister(name: string): void;
    dispatch<E extends HookEvent>(event: E, data: HookPayloadMap[E], sessionId: string): Promise<HookResult<E>>;
    getHooks(event: HookEvent): Hook[];
    private normalizeEvents;
}
//# sourceMappingURL=manager.d.ts.map