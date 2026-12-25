// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Pure state reducer — no side effects, immutable transitions
import type {
  ChatState,
  ChatStatus,
  LoopEvent,
  LoopPhase,
  UIMessage,
  MessagePart,
  ToolCallPart,
  ToolContentBlock,
  CustomPart,
  PartResolver,
} from "./types.js"
import { generateId } from "./generate-id.js"

export type ChatAction =
  | { readonly type: "send"; readonly userMessage: UIMessage }
  | { readonly type: "event"; readonly event: LoopEvent; readonly resolvers: readonly PartResolver[] }
  | { readonly type: "reset" }
  | { readonly type: "set_error"; readonly error: string }

export const INITIAL_CHAT_STATE: ChatState = {
  status: "idle",
  messages: [],
  phase: "idle",
  error: null,
  usage: { input: 0, output: 0 },
  iterations: 0,
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "send":
      return {
        ...state,
        status: "connecting",
        error: null,
        messages: [...state.messages, action.userMessage],
      }

    case "event":
      return applyLoopEvent(state, action.event, action.resolvers)

    case "reset":
      return INITIAL_CHAT_STATE

    case "set_error":
      return { ...state, status: "error", error: action.error }

    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

function applyLoopEvent(
  state: ChatState,
  event: LoopEvent,
  resolvers: readonly PartResolver[],
): ChatState {
  for (const resolver of resolvers) {
    let custom: CustomPart | null = null
    try {
      const resolved: unknown = resolver.resolve(event)
      if (
        resolved !== null &&
        typeof resolved === "object" &&
        (resolved as { type?: unknown }).type === "custom"
      ) {
        custom = resolved as CustomPart
      }
    } catch {
      custom = null
    }
    if (custom) return appendPartToAssistant(state, custom)
  }

  switch (event.type) {
    case "phase:change":
      return applyPhaseChange(state, event.to)

    case "text:delta":
      return applyTextDelta(state, event.text)

    case "reasoning:delta":
      return applyReasoningDelta(state, event.text)

    case "tool:start":
      return applyToolStart(state, event.callId, event.name, event.args)

    case "tool:progress":
      return applyToolProgress(state, event.callId, event.progress, event.total, event.message)

    case "tool:end":
      return applyToolEnd(state, event.callId, event.result)

    case "iteration:end":
      return {
        ...state,
        usage: {
          input: state.usage.input + event.usage.input,
          output: state.usage.output + event.usage.output,
        },
        iterations: event.iteration,
      }

    case "plan:ready":
      return appendPartToAssistant(state, { type: "plan", plan: event.plan })

    case "done":
      return applyDone(state)

    case "error":
      return { ...state, status: "error", error: event.error, phase: "error" }
  }
}

const PHASE_TO_STATUS: Partial<Record<LoopPhase, ChatStatus>> = {
  thinking: "streaming",
  executing: "tool-executing",
  done: "idle",
  error: "error",
}

function applyPhaseChange(state: ChatState, to: LoopPhase): ChatState {
  const status = PHASE_TO_STATUS[to] ?? state.status
  return { ...state, phase: to, status }
}

function applyTextDelta(state: ChatState, text: string): ChatState {
  const messages = [...state.messages]
  const lastMsg = messages[messages.length - 1]

  if (!lastMsg || lastMsg.role !== "assistant") {
    const newMsg: UIMessage = {
      id: generateId(),
      role: "assistant",
      parts: [{ type: "text", text, status: "streaming" }],
      createdAt: Date.now(),
    }
    return { ...state, status: "streaming", messages: [...messages, newMsg] }
  }

  const parts = [...lastMsg.parts]
  const lastPart = parts[parts.length - 1]

  if (lastPart && lastPart.type === "text" && lastPart.status === "streaming") {
    parts[parts.length - 1] = { ...lastPart, text: lastPart.text + text }
  } else {
    parts.push({ type: "text", text, status: "streaming" })
  }

  messages[messages.length - 1] = { ...lastMsg, parts }
  return { ...state, status: "streaming", messages }
}

function applyReasoningDelta(state: ChatState, text: string): ChatState {
  const messages = [...state.messages]
  const lastMsg = messages[messages.length - 1]

  if (!lastMsg || lastMsg.role !== "assistant") {
    const newMsg: UIMessage = {
      id: generateId(),
      role: "assistant",
      parts: [{ type: "reasoning", text, status: "streaming" }],
      createdAt: Date.now(),
    }
    return { ...state, status: "streaming", messages: [...messages, newMsg] }
  }

  const parts = [...lastMsg.parts]
  const lastPart = parts[parts.length - 1]

  if (lastPart && lastPart.type === "reasoning" && lastPart.status === "streaming") {
    parts[parts.length - 1] = { ...lastPart, text: lastPart.text + text }
  } else {
    parts.push({ type: "reasoning", text, status: "streaming" })
  }

  messages[messages.length - 1] = { ...lastMsg, parts }
  return { ...state, status: "streaming", messages }
}

function applyToolStart(
  state: ChatState,
  callId: string,
  name: string,
  args: Record<string, unknown>,
): ChatState {
  let messages = [...state.messages]
  let lastMsg = messages[messages.length - 1]

  if (!lastMsg || lastMsg.role !== "assistant") {
    lastMsg = {
      id: generateId(),
      role: "assistant",
      parts: [],
      createdAt: Date.now(),
    }
    messages.push(lastMsg)
  }

  const parts = [...lastMsg.parts]

  const lastPart = parts[parts.length - 1]
  if (lastPart && lastPart.type === "text" && lastPart.status === "streaming") {
    parts[parts.length - 1] = { ...lastPart, status: "complete" }
  }

  parts.push({
    type: "tool-call",
    callId,
    toolName: name,
    args,
    status: "running",
  })

  messages[messages.length - 1] = { ...lastMsg, parts }
  return { ...state, status: "tool-executing", messages }
}

function applyToolProgress(
  state: ChatState,
  callId: string,
  progress: number,
  total?: number,
  message?: string,
): ChatState {
  const messages = [...state.messages]
  const lastMsg = messages[messages.length - 1]
  if (!lastMsg || lastMsg.role !== "assistant") return state

  const parts = lastMsg.parts.map((part) => {
    if (part.type === "tool-call" && part.callId === callId) {
      return { ...part, progress, total, progressMessage: message } as ToolCallPart
    }
    return part
  })

  messages[messages.length - 1] = { ...lastMsg, parts }
  return { ...state, messages }
}

function applyToolEnd(
  state: ChatState,
  callId: string,
  result: Readonly<{ success: boolean; content: string | readonly ToolContentBlock[] }>,
): ChatState {
  const messages = [...state.messages]
  const lastMsg = messages[messages.length - 1]
  if (!lastMsg || lastMsg.role !== "assistant") return state

  const resultText =
    typeof result.content === "string"
      ? result.content
      : result.content
          .filter((b): b is Extract<ToolContentBlock, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("\n")

  const parts = lastMsg.parts.map((part) => {
    if (part.type === "tool-call" && part.callId === callId) {
      return {
        ...part,
        status: result.success ? "success" : "error",
        result: resultText,
      } as ToolCallPart
    }
    return part
  })

  messages[messages.length - 1] = { ...lastMsg, parts }
  return { ...state, messages }
}

function applyDone(state: ChatState): ChatState {
  const messages = state.messages.map((msg) => {
    if (msg.role !== "assistant") return msg
    const hasStreaming = msg.parts.some(
      (p) => (p.type === "text" || p.type === "reasoning") && p.status === "streaming",
    )
    if (!hasStreaming) return msg
    return {
      ...msg,
      parts: msg.parts.map((p) =>
        (p.type === "text" || p.type === "reasoning") && p.status === "streaming"
          ? { ...p, status: "complete" as const }
          : p,
      ),
    }
  })

  return { ...state, status: "idle", phase: "done", messages }
}

function appendPartToAssistant(state: ChatState, part: MessagePart): ChatState {
  const messages = [...state.messages]
  const lastMsg = messages[messages.length - 1]

  if (lastMsg && lastMsg.role === "assistant") {
    messages[messages.length - 1] = {
      ...lastMsg,
      parts: [...lastMsg.parts, part],
    }
  } else {
    messages.push({
      id: generateId(),
      role: "assistant",
      parts: [part],
      createdAt: Date.now(),
    })
  }

  return { ...state, messages }
}
