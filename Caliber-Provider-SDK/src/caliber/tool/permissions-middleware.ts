// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { PermissionRule } from "../agent/types.js"
import { globMatch, matchPermission } from "../agent/permissions.js"
import type { Middleware, MiddlewareContext, MiddlewareResult } from "./middleware-types.js"

export class PermissionsMiddleware implements Middleware {
  readonly name = "permissions"

  constructor(private readonly rules: readonly PermissionRule[]) {}

  async before(ctx: MiddlewareContext): Promise<MiddlewareResult> {
    const rawAction = ctx.toolCall.args.action
    const action = typeof rawAction === "string" ? rawAction : ""
    const decision = matchPermission(this.rules, ctx.toolCall.name, action)

    if (decision === "allow") {
      return { action: "continue" }
    }

    const index = this.rules.findIndex(
      (r) => globMatch(r.tool, ctx.toolCall.name) && globMatch(r.action, action),
    )
    const who = index === -1 ? "default" : `rule ${index}`
    const reason =
      decision === "deny"
        ? `Denied by ${who} for tool "${ctx.toolCall.name}" action "${action}"`
        : `Ask by ${who} for tool "${ctx.toolCall.name}" action "${action}"`
    return { action: "block", reason }
  }
}
