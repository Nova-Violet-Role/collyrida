import type { Middleware, MiddlewareContext, MiddlewareResult } from "./middleware-types.js";
export declare class WhitelistMiddleware implements Middleware {
    private readonly allowed?;
    readonly name = "whitelist";
    constructor(allowed?: readonly string[] | undefined);
    before(ctx: MiddlewareContext): Promise<MiddlewareResult>;
}
//# sourceMappingURL=whitelist-middleware.d.ts.map