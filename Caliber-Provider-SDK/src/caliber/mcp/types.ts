// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { JsonSchema } from "../schema/types.js"

export interface MCPMessage {
  readonly jsonrpc: "2.0"
  readonly id?: string | number
  readonly method?: string
  readonly params?: Readonly<Record<string, unknown>>
  readonly result?: unknown
  readonly error?: MCPError
}

export interface MCPError {
  readonly code: number
  readonly message: string
  readonly data?: unknown
}

export interface MCPTransport {
  connect(): Promise<void>
  disconnect(): Promise<void>
  send(message: MCPMessage): Promise<void>
  onMessage(handler: (message: MCPMessage) => void): void
}

export interface MCPToolDefinition {
  readonly name: string
  readonly description?: string
  readonly inputSchema: JsonSchema
}

export type MCPContentPart =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "image"; readonly data: string; readonly mimeType: string }
  | { readonly type: "resource"; readonly uri: string; readonly text?: string }

export interface MCPToolCallResult {
  readonly content: readonly MCPContentPart[]
  readonly isError?: boolean
}

export interface MCPClient {
  readonly id: string
  readonly name: string
  connect(): Promise<void>
  disconnect(): Promise<void>
  listTools(): Promise<readonly MCPToolDefinition[]>
  callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<MCPToolCallResult>
}
