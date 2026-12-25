// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { MockLLMAdapter } from "./mock-adapter.js"
import { DefaultHookManager } from "../../src/caliber/hook/manager.js"
import { DefaultToolRegistry } from "../../src/caliber/tool/registry.js"
import { DefaultToolExecutor } from "../../src/caliber/tool/executor.js"
import { DefaultContextBuilder } from "../../src/caliber/context/builder.js"
import type { LoopConfig } from "../../src/caliber/loop/types.js"
import type { AgentConfig } from "../../src/caliber/agent/types.js"
import type { Tool } from "../../src/caliber/tool/types.js"
import type { Message } from "../../src/caliber/llm/types.js"
import type {
  MCPClient,
  MCPToolDefinition,
  MCPToolCallResult,
} from "../../src/caliber/mcp/types.js"
import type {
  MemoryStore,
  MemoryEntry,
  MemorySearchResult,
} from "../../src/caliber/memory/types.js"

export function userMsg(text: string): Message {
  return { role: "user", content: text }
}

export function assistantMsg(text: string): Message {
  return { role: "assistant", content: [{ type: "text", text }] }
}

export function systemMsg(text: string): Message {
  return { role: "system", content: text }
}

export function makeAgent(overrides?: Partial<AgentConfig>): AgentConfig {
  return {
    id: "test-agent",
    name: "Test",
    prompt: "You are a test assistant.",
    maxIterations: 10,
    ...overrides,
  }
}

export function makeTool(
  name: string,
  result = "ok",
  success = true,
): Tool {
  return {
    name,
    description: `Tool ${name}`,
    parameters: { type: "object" },
    execute: async () => ({ success, content: result }),
  }
}

export function makeLoopConfig(
  llm: MockLLMAdapter,
  overrides?: Partial<LoopConfig>,
): LoopConfig {
  const tools = new DefaultToolRegistry()
  return {
    llm,
    agent: makeAgent(),
    tools,
    executor: new DefaultToolExecutor(tools),
    hooks: new DefaultHookManager(),
    context: new DefaultContextBuilder(),
    ...overrides,
  }
}

export function makeMCPClient(
  id: string,
  toolDefs: MCPToolDefinition[],
  callResult?: MCPToolCallResult,
): MCPClient {
  return {
    id,
    name: `Mock ${id}`,
    connect: async () => {},
    disconnect: async () => {},
    listTools: async () => toolDefs,
    callTool: async () =>
      callResult ?? { content: [{ type: "text", text: "mcp-ok" }] },
  }
}

export function makeMemoryEntry(
  overrides?: Partial<MemoryEntry>,
): MemoryEntry {
  return {
    id: "mem_1",
    type: "user",
    name: "role",
    content: "Senior TypeScript developer",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  }
}

export function makeMemoryStore(entries: MemoryEntry[]): MemoryStore {
  return {
    save: async () => entries[0],
    delete: async () => {},
    getAll: async () => entries,
    search: async (query, options) => {
      const results: MemorySearchResult[] = entries.map((entry) => ({
        entry,
        relevance: entry.content.toLowerCase().includes(query.toLowerCase())
          ? 0.9
          : 0.1,
      }))
      results.sort((a, b) => b.relevance - a.relevance)
      return results.slice(0, options?.maxResults ?? results.length)
    },
  }
}
