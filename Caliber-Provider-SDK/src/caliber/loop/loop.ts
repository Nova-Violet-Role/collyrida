// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import type { Message, ContentPart, Usage, UserContent } from "../llm/types.js"
import { HookEvent } from "../hook/types.js"
import { MCPToolBridge } from "../mcp/bridge.js"
import { createMemoryTools } from "../storage/memory-tool.js"
import { LoopPhase } from "./types.js"
import type {
  LoopConfig,
  LoopEvent,
  LoopResult,
  LoopState,
  RunOptions,
  RunnableLoop,
  ToolCallLog,
} from "./types.js"
import { createInitialState, transition } from "./state.js"
import { gatherPhase } from "./gather.js"
import { thinkPhase } from "./think.js"
import { executePhase } from "./execute.js"
import { verifyPhase } from "./verify.js"

const DEFAULT_MAX_ITERATIONS = 50
const DEFAULT_MAX_CONTEXT_TOKENS = 128_000
const PLAN_MODE_INSTRUCTION =
  "Create a step-by-step plan for the following task. Do not execute anything yet. " +
  "List the steps you will take, the tools you will use, and any assumptions."

function cloneMessage(message: Message): Message {
  try {
    return structuredClone(message)
  } catch {
    return { ...message }
  }
}

function cloneUserContent(input: UserContent): UserContent {
  if (typeof input === "string") return input
  try {
    return structuredClone(input)
  } catch {
    return input.map((part) => ({ ...part }))
  }
}

function mapUsage(usage: Usage): Readonly<{ input: number; output: number }> {
  return { input: usage.inputTokens, output: usage.outputTokens }
}

function determineFinishReason(
  state: LoopState,
): LoopResult["finishReason"] {
  if (state.error === "cancelled") return "cancelled"
  if (state.phase === LoopPhase.Error) return "error"
  if (state.blocked) return "blocked"
  if (state.iteration >= state.maxIterations) return "max_iterations"
  return "complete"
}

function buildLoopResult(
  state: LoopState,
  messages: readonly Message[],
  toolCallLogs: readonly ToolCallLog[],
): LoopResult {
  const lastAssistant = [...messages]
    .reverse()
    .find(
      (m): m is Extract<Message, { role: "assistant" }> =>
        m.role === "assistant",
    )

  const output = lastAssistant
    ? lastAssistant.content
        .filter(
          (p): p is Extract<ContentPart, { type: "text" }> =>
            p.type === "text",
        )
        .map((p) => p.text)
        .join("")
    : ""

  const finishReason = determineFinishReason(state)

  return {
    success: finishReason === "complete",
    output,
    iterations: state.iteration,
    totalTokens: state.tokenUsage,
    toolCalls: toolCallLogs,
    messages: [...messages],
    finishReason,
  }
}

export class AgenticLoop implements RunnableLoop {
  private readonly config: LoopConfig
  private initialized = false

  constructor(config: LoopConfig) {
    this.config = config
  }

  async run(
    input: UserContent,
    sessionId: string,
    options?: RunOptions,
  ): Promise<LoopResult> {
    const { agent, hooks } = this.config
    const abort = options?.abort
    const maxIterations = agent.maxIterations ?? DEFAULT_MAX_ITERATIONS
    let state = createInitialState(maxIterations)
    const messages: Message[] = []
    const toolCallLogs: ToolCallLog[] = []
    const emit = (e: LoopEvent): void => this.emit(e)

    try {
      await this.initialize()

      state = this.phaseTransition(state, LoopPhase.Gathering)
      const systemPrompt = await gatherPhase(this.config, input)
      if (options?.history) {
        messages.push(...options.history.map(cloneMessage))
      }
      messages.push({ role: "user", content: cloneUserContent(input) })
      await hooks.dispatch(
        HookEvent.SessionStart,
        { agentId: agent.id },
        sessionId,
      )

      if (this.config.planMode && !this.config.approvedPlan) {
        const planResult = await this.runPlanMode(
          state, messages, emit, systemPrompt, sessionId,
        )
        this.emit({ type: "done", result: planResult })
        return planResult
      }

      state = await this.runIterations(
        state, messages, toolCallLogs, emit, systemPrompt, sessionId, abort,
      )
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      state = transition(state, { type: "set_error", error: msg })
      this.emit({ type: "error", error: msg })
      try {
        await hooks.dispatch(HookEvent.Error, { error: msg }, sessionId)
      } catch {
        // Observer hooks must not lose the error result.
      }
    }

    return this.finalize(state, messages, toolCallLogs, sessionId)
  }

  private async initialize(): Promise<void> {
    if (this.initialized) return

    if (this.config.storage) {
      for (const tool of createMemoryTools(this.config.storage)) {
        this.config.tools.register(tool)
      }
    }

    if (this.config.mcpClients?.length) {
      await MCPToolBridge.registerFromClients(
        this.config.mcpClients,
        this.config.tools,
      )
    }

    this.initialized = true
  }

  private async finalize(
    state: LoopState,
    messages: readonly Message[],
    toolCallLogs: readonly ToolCallLog[],
    sessionId: string,
  ): Promise<LoopResult> {
    const result = buildLoopResult(state, messages, toolCallLogs)
    this.emit({ type: "done", result })
    try {
      await this.config.hooks.dispatch(
        HookEvent.SessionEnd,
        { reason: result.finishReason },
        sessionId,
      )
    } catch {
      // Observer hooks must not lose the finished result.
    }
    return result
  }

  private async runPlanMode(
    state: LoopState,
    messages: readonly Message[],
    emit: (e: LoopEvent) => void,
    systemPrompt: string,
    sessionId: string,
  ): Promise<LoopResult> {
    state = this.phaseTransition(state, LoopPhase.Planning)
    const planResult = await thinkPhase(
      this.config,
      emit,
      systemPrompt + "\n\n" + PLAN_MODE_INSTRUCTION,
      messages,
      state,
      sessionId,
      true,
    )
    const tokens = mapUsage(planResult.usage)
    state = transition(state, { type: "add_tokens", usage: tokens })
    this.emit({ type: "plan:ready", plan: planResult.text })

    return {
      success: true,
      output: planResult.text,
      iterations: 0,
      totalTokens: state.tokenUsage,
      toolCalls: [],
      messages: [...messages],
      finishReason: "plan_pending",
    }
  }

  private async runIterations(
    state: LoopState,
    messages: Message[],
    toolCallLogs: ToolCallLog[],
    emit: (e: LoopEvent) => void,
    systemPrompt: string,
    sessionId: string,
    abort?: AbortSignal,
  ): Promise<LoopState> {
    while (state.iteration < state.maxIterations && !state.blocked) {
      if (abort?.aborted) {
        return transition(state, { type: "set_error", error: "cancelled" })
      }

      state = transition(state, { type: "increment_iteration" })
      await this.compactAndPruneIfNeeded(messages)

      state = this.phaseTransition(state, LoopPhase.Thinking)
      const thought = await thinkPhase(
        this.config, emit, systemPrompt, messages, state, sessionId,
        false, abort,
      )
      const tokens = mapUsage(thought.usage)
      state = transition(state, { type: "add_tokens", usage: tokens })
      if (abort?.aborted) {
        return transition(state, { type: "set_error", error: "cancelled" })
      }
      this.config.tokenEstimator?.calibrate?.(
        thought.usage.inputTokens, messages, { systemChars: systemPrompt.length },
      )
      this.emit({
        type: "iteration:end",
        iteration: state.iteration,
        usage: tokens,
      })

      if (thought.toolCalls.length > 0 && thought.finishReason === "tool_calls") {
        state = this.phaseTransition(state, LoopPhase.Executing)
        const execResult = await executePhase(
          this.config, emit, thought.text, thought.toolCalls,
          messages, toolCallLogs, sessionId, abort,
        )
        state = transition(state, {
          type: "add_tool_calls",
          count: thought.toolCalls.length,
        })

        if (execResult.blocked) {
          return transition(state, {
            type: "set_blocked",
            reason: "Tool execution blocked",
          })
        }

        state = this.phaseTransition(state, LoopPhase.Verifying)
        continue
      }

      state = this.phaseTransition(state, LoopPhase.Verifying)
      if (thought.text) {
        messages.push({
          role: "assistant",
          content: [{ type: "text", text: thought.text }],
        })
      }

      const shouldContinue = await verifyPhase(
        this.config, thought.text, thought.finishReason, sessionId,
      )
      if (!shouldContinue) {
        return this.phaseTransition(state, LoopPhase.Done)
      }
    }

    return state
  }

  private phaseTransition(state: LoopState, phase: LoopPhase): LoopState {
    const from = state.phase
    const next = transition(state, { type: "next_phase", phase })
    this.emit({ type: "phase:change", from, to: phase })
    return next
  }

  private emit(event: LoopEvent): void {
    this.config.onEvent?.(event)
  }

  private async compactAndPruneIfNeeded(messages: Message[]): Promise<void> {
    const { pruner, compactor } = this.config
    if (!pruner) return

    const maxTokens = this.config.maxContextTokens ?? DEFAULT_MAX_CONTEXT_TOKENS
    if (!pruner.shouldPrune(messages, maxTokens)) return

    if (compactor) {
      const compacted = await compactor.compact(messages)
      messages.length = 0
      messages.push(...compacted)
    }

    if (pruner.shouldPrune(messages, maxTokens)) {
      const pruned = pruner.prune(messages, {
        maxTokens,
        preserveSystemPrompt: true,
        preserveLastN: this.config.prunePreserveLastN,
      })
      messages.length = 0
      messages.push(...pruned)
    }
  }
}
