export declare class MCPRequestError extends Error {
    readonly code: number;
    constructor(code: number, message: string);
}
export declare class MCPConnectionError extends Error {
    constructor(message?: string);
}
export declare class MCPTimeoutError extends Error {
    readonly method: string;
    constructor(method: string);
}
//# sourceMappingURL=errors.d.ts.map