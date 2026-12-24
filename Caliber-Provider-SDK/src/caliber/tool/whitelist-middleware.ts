import type { Middleware, MiddlewareContext, MiddlewareResult } from "./middleware-types.js"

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
