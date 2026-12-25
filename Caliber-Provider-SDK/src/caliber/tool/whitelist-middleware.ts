// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Middleware, MiddlewareContext, MiddlewareResult } from "./middleware-types.ts"

export class WhitelistMiddleware implements Middleware {
  readonly name = "whitelist"

  constructor(private readonly allowed?: readonly string[]) {}

  async before(ctx: MiddlewareContext): Promise<MiddlewareResult> {
    if (this.allowed === undefined) {
      return { action: "continue" }
    }
    if (this.allowed.includes(ctx.toolCall.name)) {
      return { action: "continue" }
    }
    return {
      action: "block",
      reason: `Tool "${ctx.toolCall.name}" is not in the allowed tools`,
    }
  }
}
