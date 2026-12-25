// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { MCPRequestError, MCPConnectionError } from "./errors.js";
export const JSONRPC_VERSION = "2.0";
export class JsonRpcClient {
    nextId = 1;
    pending = new Map();
    createRequest(method, params) {
        const id = this.nextId++;
        return {
            jsonrpc: JSONRPC_VERSION,
            id,
            method,
            params,
        };
    }
    waitForResponse(id) {
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
        });
    }
    handleMessage(message) {
        if (message.id == null)
            return;
        let id;
        if (typeof message.id === "string") {
            if (!/^-?\d+$/.test(message.id))
                return;
            id = Number(message.id);
        }
        else {
            id = message.id;
        }
        const pending = this.pending.get(id);
        if (!pending)
            return;
        this.pending.delete(id);
        if (message.error) {
            pending.reject(new MCPRequestError(message.error.code, message.error.message));
        }
        else {
            pending.resolve(message.result);
        }
    }
    async request(method, params, send) {
        const msg = this.createRequest(method, params);
        const promise = this.waitForResponse(msg.id);
        await send(msg);
        return promise;
    }
    clear() {
        for (const [, pending] of this.pending) {
            pending.reject(new MCPConnectionError("Connection closed"));
        }
        this.pending.clear();
    }
}
//# sourceMappingURL=json-rpc.js.map