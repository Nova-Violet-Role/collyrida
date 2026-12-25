// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { DuplicateRegistrationError } from "../errors.js";
export class DefaultToolRegistry {
    tools = new Map();
    register(tool) {
        if (this.tools.has(tool.name)) {
            throw new DuplicateRegistrationError("Tool", tool.name);
        }
        this.tools.set(tool.name, tool);
    }
    get(name) {
        return this.tools.get(name);
    }
    getAll() {
        return [...this.tools.values()];
    }
    getDeferred() {
        return [...this.tools.values()].filter((t) => t.shouldDefer === true);
    }
    getNonDeferred() {
        return [...this.tools.values()].filter((t) => t.shouldDefer !== true);
    }
    has(name) {
        return this.tools.has(name);
    }
}
//# sourceMappingURL=registry.js.map