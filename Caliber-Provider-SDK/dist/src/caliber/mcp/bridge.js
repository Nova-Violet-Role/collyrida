// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { globMatch } from "../agent/permissions.js";
export class MCPToolBridge {
    client;
    prefix;
    include;
    exclude;
    constructor(client, options) {
        this.client = client;
        this.prefix = options?.toolPrefix ?? `${client.id}_`;
        this.include = options?.includeFilter;
        this.exclude = options?.excludeFilter;
    }
    async discoverTools() {
        const mcpTools = await this.client.listTools();
        return mcpTools
            .filter((t) => this.shouldInclude(t.name))
            .map((t) => this.convertTool(t));
    }
    async registerAll(registry) {
        const tools = await this.discoverTools();
        for (const tool of tools) {
            if (!registry.has(tool.name)) {
                registry.register(tool);
            }
        }
    }
    static async registerFromClients(clients, registry, options) {
        for (const client of clients) {
            const bridge = new MCPToolBridge(client, options);
            await bridge.registerAll(registry);
        }
    }
    convertTool(mcpTool) {
        const client = this.client;
        const originalName = mcpTool.name;
        return {
            name: `${this.prefix}${originalName}`,
            description: mcpTool.description ?? "",
            parameters: mcpTool.inputSchema,
            execute: async (args, _context) => {
                const result = await client.callTool(originalName, args);
                const textParts = result.content
                    .filter((p) => p.type === "text")
                    .map((p) => p.text);
                const files = result.content
                    .filter((p) => p.type === "image")
                    .map((p) => ({
                    name: "image",
                    mimeType: p.mimeType,
                    data: p.data,
                }));
                return {
                    success: !result.isError,
                    content: textParts.join("\n") || (result.isError ? "MCP tool error" : ""),
                    ...(files.length > 0 ? { files } : {}),
                };
            },
        };
    }
    shouldInclude(name) {
        if (this.exclude?.some((p) => globMatch(p, name)))
            return false;
        if (this.include && !this.include.some((p) => globMatch(p, name)))
            return false;
        return true;
    }
}
//# sourceMappingURL=bridge.js.map