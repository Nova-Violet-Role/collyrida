// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export class WhitelistMiddleware {
    allowed;
    name = "whitelist";
    constructor(allowed) {
        this.allowed = allowed;
    }
    async before(ctx) {
        if (this.allowed === undefined) {
            return { action: "continue" };
        }
        if (this.allowed.includes(ctx.toolCall.name)) {
            return { action: "continue" };
        }
        return {
            action: "block",
            reason: `Tool "${ctx.toolCall.name}" is not in the allowed tools`,
        };
    }
}
//# sourceMappingURL=whitelist-middleware.js.map