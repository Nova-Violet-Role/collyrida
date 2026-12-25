// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Tool } from "./types.js"
import type { ToolRegistry } from "./executor-types.js"
import { DuplicateRegistrationError } from "../errors.js"

export class DefaultToolRegistry implements ToolRegistry {
  private readonly tools = new Map<string, Tool>()

  register(tool: Tool): void {
    if (this.tools.has(tool.name)) {
      throw new DuplicateRegistrationError("Tool", tool.name)
    }
    this.tools.set(tool.name, tool)
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name)
  }

  getAll(): readonly Tool[] {
    return [...this.tools.values()]
  }

  getDeferred(): readonly Tool[] {
    return [...this.tools.values()].filter((t) => t.shouldDefer === true)
  }

  getNonDeferred(): readonly Tool[] {
    return [...this.tools.values()].filter((t) => t.shouldDefer !== true)
  }

  has(name: string): boolean {
    return this.tools.has(name)
  }
}
