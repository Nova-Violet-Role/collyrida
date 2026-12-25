// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Tool, ToolResult } from "../tool/types.ts"
import type { ToolRegistry } from "../tool/executor-types.ts"
import { globMatch } from "../agent/permissions.ts"
import type { MCPClient, MCPToolDefinition } from "./types.ts"

export interface MCPBridgeOptions {
  readonly toolPrefix?: string
  readonly includeFilter?: readonly string[]
  readonly excludeFilter?: readonly string[]
}

export class MCPToolBridge {
  private readonly client: MCPClient
  private readonly prefix: string
  private readonly include?: readonly string[]
  private readonly exclude?: readonly string[]

  constructor(client: MCPClient, options?: MCPBridgeOptions) {
    this.client = client
    this.prefix = options?.toolPrefix ?? `${client.id}_`
    this.include = options?.includeFilter
    this.exclude = options?.excludeFilter
  }

  async discoverTools(): Promise<readonly Tool[]> {
    const mcpTools = await this.client.listTools()
    return mcpTools
      .filter((t) => this.shouldInclude(t.name))
      .map((t) => this.convertTool(t))
  }

  async registerAll(registry: ToolRegistry): Promise<void> {
    const tools = await this.discoverTools()
    for (const tool of tools) {
      if (!registry.has(tool.name)) {
        registry.register(tool)
      }
    }
  }

  static async registerFromClients(
    clients: readonly MCPClient[],
    registry: ToolRegistry,
    options?: MCPBridgeOptions,
  ): Promise<void> {
    for (const client of clients) {
      const bridge = new MCPToolBridge(client, options)
      await bridge.registerAll(registry)
    }
  }

  private convertTool(mcpTool: MCPToolDefinition): Tool {
    const client = this.client
    const originalName = mcpTool.name

    return {
      name: `${this.prefix}${originalName}`,
      description: mcpTool.description ?? "",
      parameters: mcpTool.inputSchema,
      execute: async (args, _context): Promise<ToolResult> => {
        const result = await client.callTool(originalName, args)

        const textParts = result.content
          .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
          .map((p) => p.text)

        const files = result.content
          .filter((p): p is Extract<typeof p, { type: "image" }> => p.type === "image")
          .map((p) => ({
            name: "image",
            mimeType: p.mimeType,
            data: p.data,
          }))

        return {
          success: !result.isError,
          content: textParts.join("\n") || (result.isError ? "MCP tool error" : ""),
          ...(files.length > 0 ? { files } : {}),
        }
      },
    }
  }

  private shouldInclude(name: string): boolean {
    if (this.exclude?.some((p) => globMatch(p, name))) return false
    if (this.include && !this.include.some((p) => globMatch(p, name))) return false
    return true
  }
}
