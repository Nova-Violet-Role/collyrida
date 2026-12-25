// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// StdioMCPClient — spawns an MCP server as child process, communicates via stdin/stdout
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { MCPConnectionError, MCPTimeoutError } from "./errors.js";
import { JsonRpcClient, JSONRPC_VERSION } from "./json-rpc.js";
const DEFAULT_TIMEOUT = 30_000;
const CLIENT_VERSION = "1.0.0";
const MCP_PROTOCOL_VERSION = "2024-11-05";
const MCP_METHOD_INITIALIZE = "initialize";
const MCP_METHOD_INITIALIZED = "notifications/initialized";
const MCP_METHOD_LIST_TOOLS = "tools/list";
const MCP_METHOD_CALL_TOOL = "tools/call";
export class StdioMCPClient {
    id;
    name;
    config;
    rpc = new JsonRpcClient();
    process = null;
    connected = false;
    constructor(config) {
        this.id = config.id;
        this.name = config.name;
        this.config = config;
    }
    async connect() {
        if (this.connected)
            return;
        try {
            this.process = spawn(this.config.command, [...(this.config.args ?? [])], {
                stdio: ["pipe", "pipe", "pipe"],
                env: { ...process.env, ...this.config.env },
                cwd: this.config.cwd,
            });
        }
        catch (err) {
            throw new MCPConnectionError(err instanceof Error ? err.message : "Failed to spawn MCP server");
        }
        this.process.on("error", () => {
            this.connected = false;
            this.rpc.clear();
        });
        this.process.stderr?.resume();
        const rl = createInterface({ input: this.process.stdout });
        rl.on("line", (line) => {
            try {
                const message = JSON.parse(line);
                this.rpc.handleMessage(message);
            }
            catch {
                // Non-JSON output — ignore (server logs, etc.)
            }
        });
        this.process.on("exit", () => {
            this.connected = false;
            this.rpc.clear();
        });
        this.connected = true;
        await this.request(MCP_METHOD_INITIALIZE, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {},
            clientInfo: { name: this.name, version: CLIENT_VERSION },
        });
        await this.notify(MCP_METHOD_INITIALIZED);
    }
    async disconnect() {
        if (!this.connected || !this.process)
            return;
        this.rpc.clear();
        this.process.kill();
        this.process = null;
        this.connected = false;
    }
    async listTools() {
        const result = (await this.request(MCP_METHOD_LIST_TOOLS, {}));
        return result.tools ?? [];
    }
    async callTool(name, args) {
        const result = (await this.request(MCP_METHOD_CALL_TOOL, {
            name,
            arguments: args,
        }));
        return result;
    }
    ensureConnected() {
        if (!this.process?.stdin) {
            throw new MCPConnectionError();
        }
    }
    sendMessage(msg) {
        this.process.stdin.write(JSON.stringify(msg) + "\n");
    }
    async request(method, params) {
        this.ensureConnected();
        const timeout = this.config.timeout ?? DEFAULT_TIMEOUT;
        let timer;
        const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new MCPTimeoutError(method)), timeout);
        });
        try {
            return await Promise.race([
                this.rpc.request(method, params, async (msg) => {
                    this.sendMessage(msg);
                }),
                timeoutPromise,
            ]);
        }
        finally {
            if (timer)
                clearTimeout(timer);
        }
    }
    async notify(method) {
        this.ensureConnected();
        const msg = { jsonrpc: JSONRPC_VERSION, method };
        this.sendMessage(msg);
    }
}
//# sourceMappingURL=stdio-mcp-client.js.map