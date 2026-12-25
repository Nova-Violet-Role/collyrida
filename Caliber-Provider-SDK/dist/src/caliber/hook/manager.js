// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { HookEvent } from "./types.js";
import { DuplicateRegistrationError } from "../errors.js";
const DEFAULT_HOOK_PRIORITY = 100;
export class DefaultHookManager {
    hooksByName = new Map();
    hooksByEvent = new Map();
    register(hook) {
        if (this.hooksByName.has(hook.name)) {
            throw new DuplicateRegistrationError("Hook", hook.name);
        }
        this.hooksByName.set(hook.name, hook);
        for (const event of this.normalizeEvents(hook.event)) {
            const list = this.hooksByEvent.get(event) ?? [];
            list.push(hook);
            list.sort((a, b) => (a.priority ?? DEFAULT_HOOK_PRIORITY) -
                (b.priority ?? DEFAULT_HOOK_PRIORITY));
            this.hooksByEvent.set(event, list);
        }
    }
    unregister(name) {
        const hook = this.hooksByName.get(name);
        if (!hook)
            return;
        this.hooksByName.delete(name);
        for (const event of this.normalizeEvents(hook.event)) {
            const list = this.hooksByEvent.get(event);
            if (list) {
                this.hooksByEvent.set(event, list.filter((h) => h.name !== name));
            }
        }
    }
    async dispatch(event, data, sessionId) {
        const hooks = this.hooksByEvent.get(event) ?? [];
        let lastModify = null;
        for (const hook of hooks) {
            const payload = {
                event,
                sessionId,
                timestamp: Date.now(),
                data,
            };
            const result = (await hook.handler(payload));
            if (result.action === "block") {
                return result;
            }
            if (result.action === "modify") {
                lastModify = result;
            }
        }
        return lastModify ?? { action: "continue" };
    }
    getHooks(event) {
        return [...(this.hooksByEvent.get(event) ?? [])];
    }
    normalizeEvents(event) {
        return Array.isArray(event) ? event : [event];
    }
}
//# sourceMappingURL=manager.js.map