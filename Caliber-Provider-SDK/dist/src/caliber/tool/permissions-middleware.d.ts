import type { PermissionRule } from "../agent/types.ts";
import type { Middleware, MiddlewareContext, MiddlewareResult } from "./middleware-types.ts";
export declare class PermissionsMiddleware implements Middleware {
    private readonly rules;
    readonly name = "permissions";
    constructor(rules: readonly PermissionRule[]);
    before(ctx: MiddlewareContext): Promise<MiddlewareResult>;
}
//# sourceMappingURL=permissions-middleware.d.ts.map