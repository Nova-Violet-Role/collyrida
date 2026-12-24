import type { PermissionRule } from "./types.js";
/** Match a tool+action against permission rules. First matching rule wins. Default: "ask". */
export declare function matchPermission(rules: readonly PermissionRule[], toolName: string, action: string): "allow" | "deny" | "ask";
/** Simple glob match — supports * (any run) and ? (single char).
    Wildcards never match line terminators, mirroring regex `.`;
    literals match themselves. Two-pointer scan with a saved star
    position keeps pathological patterns linear (RR-07). */
export declare function globMatch(pattern: string, value: string): boolean;
//# sourceMappingURL=permissions.d.ts.map