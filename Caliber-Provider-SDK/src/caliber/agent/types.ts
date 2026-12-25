// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Agent contracts.
export interface AgentConfig {
  readonly id: string
  readonly name: string
  readonly prompt: string
  readonly model?: string
  readonly temperature?: number
  readonly maxIterations?: number
  readonly maxSteps?: number
  readonly tools?: readonly string[]
  readonly skills?: readonly string[]
  readonly permissions?: readonly PermissionRule[]
}

export interface PermissionRule {
  readonly tool: string
  readonly action: string
  readonly decision: "allow" | "deny" | "ask"
}

export interface SubagentConfig {
  readonly agent: AgentConfig
  readonly task: string
  readonly parentSessionId: string
  readonly inheritTools?: boolean
  readonly inheritSkills?: readonly string[]
  readonly timeout?: number
  readonly abort?: AbortSignal
}

export interface SubagentResult {
  readonly success: boolean
  readonly output: string
  readonly tokenUsage: Readonly<{ input: number; output: number }>
  readonly iterations: number
}

export interface SubagentRunner {
  spawn(config: SubagentConfig): Promise<SubagentResult>
  spawnParallel(configs: readonly SubagentConfig[]): Promise<SubagentResult[]>
}
