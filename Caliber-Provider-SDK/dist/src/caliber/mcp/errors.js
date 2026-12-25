// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export class MCPRequestError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.name = "MCPRequestError";
        this.code = code;
    }
}
export class MCPConnectionError extends Error {
    constructor(message = "MCP client not connected") {
        super(message);
        this.name = "MCPConnectionError";
    }
}
export class MCPTimeoutError extends Error {
    method;
    constructor(method) {
        super(`MCP request timed out: ${method}`);
        this.name = "MCPTimeoutError";
        this.method = method;
    }
}
//# sourceMappingURL=errors.js.map