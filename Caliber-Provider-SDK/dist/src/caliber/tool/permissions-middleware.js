// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { globMatch, matchPermission } from "../agent/permissions.js";
export class PermissionsMiddleware {
    rules;
    name = "permissions";
    constructor(rules) {
        this.rules = rules;
    }
    async before(ctx) {
        const rawAction = ctx.toolCall.args.action;
        const action = typeof rawAction === "string" ? rawAction : "";
        const decision = matchPermission(this.rules, ctx.toolCall.name, action);
        if (decision === "allow") {
            return { action: "continue" };
        }
        const index = this.rules.findIndex((r) => globMatch(r.tool, ctx.toolCall.name) && globMatch(r.action, action));
        const who = index === -1 ? "default" : `rule ${index}`;
        const reason = decision === "deny"
            ? `Denied by ${who} for tool "${ctx.toolCall.name}" action "${action}"`
            : `Ask by ${who} for tool "${ctx.toolCall.name}" action "${action}"`;
        return { action: "block", reason };
    }
}
//# sourceMappingURL=permissions-middleware.js.map