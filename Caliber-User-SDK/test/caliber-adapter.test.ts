// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { AnthropicAdapter } from "../src/caliber/adapter/anthropic-adapter"
import { AnthropicStreamParser } from "../src/caliber/adapter/anthropic-stream-parser"
import { OpenAIAdapter } from "../src/caliber/adapter/openai-adapter"
import { OpenAIStreamParser } from "../src/caliber/adapter/openai-stream-parser"
import { LLMRequestError, LLMStreamError } from "../src/caliber/errors"
import type { LLMRequest, StreamEvent } from "../src/caliber/llm/types"

function sseEvent(data: Record<string, unknown>): string {
  const type = data.type as string
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`
}

function makeSSEBody(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
}

function mockFetchResponse(chunks: string[], status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    body: makeSSEBody(chunks),
    text: async () => "error body",
    headers: new Headers(),
    redirected: false,
    statusText: "OK",
    type: "basic",
    url: "",
    clone: () => ({}) as Response,
    arrayBuffer: async () => new ArrayBuffer(0),
    blob: async () => new Blob(),
    formData: async () => new FormData(),
    json: async () => ({}),
    bytes: async () => new Uint8Array(),
  } as Response
}

function emptyStreamChunks(): string[] {
  return [
    sseEvent({ type: "message_start", message: { usage: { input_tokens: 0, output_tokens: 0 } } }),
    sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 0 } }),
    sseEvent({ type: "message_stop" }),
  ]
}

async function collectEvents(chunks: string[]): Promise<StreamEvent[]> {
  const parser = new AnthropicStreamParser()
  const events: StreamEvent[] = []
  for await (const e of parser.parse(makeSSEBody(chunks))) {
    events.push(e)
  }
  return events
}

const baseRequest: LLMRequest = {
  model: "test-model",
  systemPrompt: "You are helpful.",
  messages: [{ role: "user", content: "hello" }],
  temperature: 0.7,
}

const realFetch = globalThis.fetch

beforeEach(() => {
  globalThis.fetch = realFetch
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe("AnthropicAdapter", () => {
  test("streams text response", async () => {
    const chunks = [
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "text" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hi" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 3 } }),
      sseEvent({ type: "message_stop" }),
    ]
    globalThis.fetch = (async () => mockFetchResponse(chunks)) as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    const stream = await adapter.stream(baseRequest)
    const events: StreamEvent[] = []
    for await (const e of stream) {
      events.push(e)
    }
    expect(events[0]).toEqual({ type: "text-delta", text: "Hi" })
    const finish = events.find((e) => e.type === "finish")!
    if (finish.type === "finish") {
      expect(finish.reason).toBe("stop")
      expect(finish.usage).toEqual({ inputTokens: 10, outputTokens: 3 })
    }
  })

  test("sends correct request body", async () => {
    let capturedBody: Record<string, unknown> = {}
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse(emptyStreamChunks())
    }) as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    const stream = await adapter.stream({
      ...baseRequest,
      tools: [{ name: "read", description: "Read file", parameters: { type: "object" } }],
      maxTokens: 1000,
    })
    for await (const _ of stream) {
      // drain
    }
    expect(capturedBody.model).toBe("test-model")
    expect(capturedBody.system).toBe("You are helpful.")
    expect(capturedBody.stream).toBe(true)
    expect(capturedBody.max_tokens).toBe(1000)
    expect(capturedBody.tools).toHaveLength(1)
    const msgs = capturedBody.messages as Array<Record<string, unknown>>
    expect(msgs.every((m) => m.role !== "system")).toBe(true)
  })

  test("sends x-api-key and anthropic-version headers", async () => {
    let capturedHeaders: Record<string, string> = {}
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedHeaders = Object.fromEntries(Object.entries(init.headers as Record<string, string>))
      return mockFetchResponse(emptyStreamChunks())
    }) as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    const s = await adapter.stream(baseRequest)
    for await (const _ of s) {
      // drain
    }
    expect(capturedHeaders["x-api-key"]).toBe("test-key")
    expect(capturedHeaders["anthropic-version"]).toBe("2023-06-01")
  })

  test("throws LLMRequestError on non-OK response", async () => {
    globalThis.fetch = (async () => ({
      ok: false,
      status: 429,
      headers: new Headers(),
      text: async () => "rate limited",
    })) as unknown as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    try {
      await adapter.stream(baseRequest)
      throw new Error("should have thrown")
    } catch (e) {
      expect(e).toBeInstanceOf(LLMRequestError)
      expect((e as InstanceType<typeof LLMRequestError>).statusCode).toBe(429)
    }
  })

  test("Retry-After header lands on the thrown error (RR-15)", async () => {
    globalThis.fetch = (async () => ({
      ok: false,
      status: 429,
      headers: new Headers({ "retry-after": "3" }),
      text: async () => "rate limited",
    })) as unknown as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    try {
      await adapter.stream(baseRequest)
      throw new Error("should have thrown")
    } catch (e) {
      expect(e).toBeInstanceOf(LLMRequestError)
      expect((e as InstanceType<typeof LLMRequestError>).retryAfterMs).toBe(3000)
    }
  })

  test("throws LLMStreamError on null response body", async () => {
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      body: null,
    })) as unknown as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    await expect(adapter.stream(baseRequest)).rejects.toBeInstanceOf(LLMStreamError)
  })

  test("converts tool messages to tool_result format", async () => {
    let capturedBody: { messages: Array<Record<string, unknown>> } = { messages: [] }
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse(emptyStreamChunks())
    }) as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    const s = await adapter.stream({
      model: "test-model",
      systemPrompt: "sys",
      messages: [
        { role: "user", content: "read file" },
        {
          role: "assistant",
          content: [
            { type: "text", text: "I'll read it" },
            { type: "tool_call", id: "tc1", name: "read", args: { path: "/a" } },
          ],
        },
        { role: "tool", toolCallId: "tc1", content: "file content" },
      ],
    })
    for await (const _ of s) {
      // drain
    }
    const msgs = capturedBody.messages
    expect(msgs).toHaveLength(3)
    expect(msgs[0].role).toBe("user")
    expect(msgs[1].role).toBe("assistant")
    expect(msgs[2].role).toBe("user")
    const content = msgs[2].content as Array<Record<string, unknown>>
    expect(content[0].type).toBe("tool_result")
    expect(content[0].tool_use_id).toBe("tc1")
  })

  test("uses custom baseURL", async () => {
    let capturedUrl = ""
    globalThis.fetch = (async (url: string) => {
      capturedUrl = url
      return mockFetchResponse(emptyStreamChunks())
    }) as typeof fetch
    const customAdapter = new AnthropicAdapter({ apiKey: "key", baseURL: "https://my-proxy.com" })
    const s = await customAdapter.stream(baseRequest)
    for await (const _ of s) {
      // drain
    }
    expect(capturedUrl).toBe("https://my-proxy.com/v1/messages")
  })
})

describe("AnthropicStreamParser", () => {
  test("parses text-delta events", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "text" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: " world" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(2)
    expect(deltas[0].type === "text-delta" && deltas[0].text).toBe("Hello")
    expect(deltas[1].type === "text-delta" && deltas[1].text).toBe(" world")
  })

  test("parses tool-call with argument accumulation", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 20, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "tc1", name: "read_file" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"pa' } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: 'th":"/a"}' } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 10 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const start = events.find((e) => e.type === "tool-call-start")
    expect(start).toEqual({ type: "tool-call-start", id: "tc1", name: "read_file" })
    const completed = events.find((e) => e.type === "tool-call")
    expect(completed).toEqual({ type: "tool-call", id: "tc1", name: "read_file", args: { path: "/a" } })
  })

  test("maps stop reasons correctly", async () => {
    const testCases = [
      { stop: "end_turn", expected: "stop" },
      { stop: "tool_use", expected: "tool_calls" },
      { stop: "max_tokens", expected: "length" },
      { stop: "unknown", expected: "error" },
    ]
    for (const { stop, expected } of testCases) {
      const events = await collectEvents([
        sseEvent({ type: "message_start", message: { usage: { input_tokens: 0, output_tokens: 0 } } }),
        sseEvent({ type: "message_delta", delta: { stop_reason: stop }, usage: { output_tokens: 0 } }),
        sseEvent({ type: "message_stop" }),
      ])
      const finish = events.find((e) => e.type === "finish")
      expect(finish).toBeDefined()
      if (finish?.type === "finish") {
        expect(finish.reason).toBe(expected)
      }
    }
  })

  test("tracks usage from message_start and message_delta", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 150, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "text" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hi" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 80 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const finish = events.find((e) => e.type === "finish")
    if (finish?.type === "finish") {
      expect(finish.usage.inputTokens).toBe(150)
      expect(finish.usage.outputTokens).toBe(80)
    }
  })

  test("handles multiple tool calls", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 0, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "tc1", name: "read" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"p":1}' } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "tc2", name: "write" } }),
      sseEvent({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"p":2}' } }),
      sseEvent({ type: "content_block_stop", index: 1 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 0 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const completed = events.filter((e) => e.type === "tool-call")
    expect(completed).toHaveLength(2)
    expect(completed[0]).toMatchObject({ name: "read", args: { p: 1 } })
    expect(completed[1]).toMatchObject({ name: "write", args: { p: 2 } })
  })

  test("handles malformed tool-call arguments", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 0, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "tc1", name: "broken" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: "{bad json" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 0 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const completed = events.find((e) => e.type === "tool-call")
    if (completed?.type === "tool-call") {
      expect(completed.args).toEqual({})
    }
  })

  test("handles malformed JSON gracefully", async () => {
    const events = await collectEvents([
      "data: {invalid json}\n\n",
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 0, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "text" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 0 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(1)
  })
})

describe("system fold", () => {
  async function capturedRequest(request: LLMRequest): Promise<Record<string, unknown>> {
    let capturedBody: Record<string, unknown> = {}
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse(emptyStreamChunks())
    }) as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    const s = await adapter.stream(request)
    for await (const _ of s) {
      // drain
    }
    return capturedBody
  }

  test("folds history systems after the prompt with blank lines", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "Base",
      messages: [
        { role: "system", content: "S1" },
        { role: "user", content: "hi" },
        { role: "system", content: "S2" },
      ],
    })
    expect(body.system).toBe("Base\n\nS1\n\nS2")
    const msgs = body.messages as Array<Record<string, unknown>>
    expect(msgs.every((m) => m.role !== "system")).toBe(true)
    expect(msgs).toHaveLength(1)
  })

  test("fold with empty prompt uses history only", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "",
      messages: [{ role: "system", content: "S1" }],
    })
    expect(body.system).toBe("S1")
  })

  test("fold with nothing to fold omits the field", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "",
      messages: [{ role: "user", content: "hi" }],
    })
    expect("system" in body).toBe(false)
  })

  test("fold skips empty strings", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "",
      messages: [
        { role: "system", content: "" },
        { role: "system", content: "S" },
      ],
    })
    expect(body.system).toBe("S")
  })

  test("fold skips whitespace-only parts (RR-11)", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "  ",
      messages: [
        { role: "system", content: "S" },
        { role: "system", content: "\t\n" },
      ],
    })
    expect(body.system).toBe("S")
  })

  test("fold with only whitespace omits the field (RR-11)", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: " ",
      messages: [{ role: "system", content: "  " }],
    })
    expect("system" in body).toBe(false)
  })

  test("fold keeps surviving parts untrimmed (RR-11)", async () => {
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "",
      messages: [{ role: "system", content: " S " }],
    })
    expect(body.system).toBe(" S ")
  })

  test("fold at scale joins every part once (RR-11)", async () => {
    const systems = Array.from({ length: 200 }, (_, i) => ({
      role: "system" as const,
      content: `S${i}`,
    }))
    const body = await capturedRequest({
      model: "test-model",
      systemPrompt: "Base",
      messages: systems,
    })
    const parts = (body.system as string).split("\n\n")
    expect(parts).toHaveLength(201)
    expect(parts[0]).toBe("Base")
    expect(parts[200]).toBe("S199")
  })
})

describe("user content blocks", () => {
  async function capturedMessages(request: LLMRequest): Promise<Array<Record<string, unknown>>> {
    let capturedBody: { messages: Array<Record<string, unknown>> } = { messages: [] }
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse(emptyStreamChunks())
    }) as typeof fetch
    const adapter = new AnthropicAdapter({ apiKey: "test-key" })
    const s = await adapter.stream(request)
    for await (const _ of s) {
      // drain
    }
    return capturedBody.messages
  }

  test("maps text arrays element-wise", async () => {
    const msgs = await capturedMessages({
      model: "test-model",
      systemPrompt: "sys",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "a" },
            { type: "text", text: "b" },
          ],
        },
      ],
    })
    expect(msgs).toHaveLength(1)
    expect(msgs[0].content).toEqual([
      { type: "text", text: "a" },
      { type: "text", text: "b" },
    ])
  })

  test("maps image parts to url-source image blocks", async () => {
    const msgs = await capturedMessages({
      model: "test-model",
      systemPrompt: "sys",
      messages: [
        {
          role: "user",
          content: [{ type: "image_url", image_url: { url: "https://x/y.png" } }],
        },
      ],
    })
    expect(msgs).toHaveLength(1)
    expect(msgs[0].content).toEqual([
      { type: "image", source: { type: "url", url: "https://x/y.png" } },
    ])
  })
})

describe("thinking capture", () => {
  test("emits reasoning deltas", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "thinking" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Let me " } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "think." } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 4 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const deltas = events.filter((e) => e.type === "reasoning-delta")
    expect(deltas).toHaveLength(2)
    expect(deltas[0].type === "reasoning-delta" && deltas[0].text).toBe("Let me ")
    expect(deltas[1].type === "reasoning-delta" && deltas[1].text).toBe("think.")
  })

  test("emits completed reasoning with accumulated text", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "thinking" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "A" } }),
      sseEvent({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "B" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 4 } }),
      sseEvent({ type: "message_stop" }),
    ])
    const completed = events.find((e) => e.type === "reasoning")
    expect(completed).toEqual({ type: "reasoning", text: "AB" })
  })

  test("skips redacted thinking blocks", async () => {
    const events = await collectEvents([
      sseEvent({ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } }),
      sseEvent({ type: "content_block_start", index: 0, content_block: { type: "redacted_thinking" } }),
      sseEvent({ type: "content_block_stop", index: 0 }),
      sseEvent({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } }),
      sseEvent({ type: "message_stop" }),
    ])
    expect(events.some((e) => e.type === "reasoning-delta" || e.type === "reasoning")).toBe(false)
    expect(events.some((e) => e.type === "finish")).toBe(true)
  })
})

function sseChunk(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`
}

async function collectOpenAIEvents(chunks: string[]): Promise<StreamEvent[]> {
  const parser = new OpenAIStreamParser()
  const events: StreamEvent[] = []
  for await (const e of parser.parse(makeSSEBody(chunks))) {
    events.push(e)
  }
  return events
}

describe("OpenAIStreamParser", () => {
  test("parses text-delta events", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { content: "Hello" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: { content: " world" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 10, completion_tokens: 5 } }),
    ])

    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(2)
    expect(deltas[0].type === "text-delta" && deltas[0].text).toBe("Hello")
    expect(deltas[1].type === "text-delta" && deltas[1].text).toBe(" world")
  })

  test("parses tool-call with argument accumulation", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: 0,
              id: "tc1",
              type: "function",
              function: { name: "read", arguments: '{"pa' },
            }],
          },
          finish_reason: null,
        }],
      }),
      sseChunk({
        choices: [{
          index: 0,
          delta: { tool_calls: [{ index: 0, function: { arguments: 'th":"/a"}' } }] },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      sseChunk({ usage: { prompt_tokens: 20, completion_tokens: 10 } }),
    ])

    const start = events.find((e) => e.type === "tool-call-start")
    expect(start).toEqual({ type: "tool-call-start", id: "tc1", name: "read" })

    const delta = events.find((e) => e.type === "tool-call-delta")
    expect(delta).toBeDefined()
    if (delta?.type === "tool-call-delta") {
      expect(delta.id).toBe("tc1")
      expect(delta.args).toBe('th":"/a"}')
    }

    const completed = events.find((e) => e.type === "tool-call")
    expect(completed).toEqual({
      type: "tool-call",
      id: "tc1",
      name: "read",
      args: { path: "/a" },
    })
  })

  test("handles multiple simultaneous tool calls", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [
              { index: 0, id: "tc1", type: "function", function: { name: "read", arguments: '{"p":1}' } },
              { index: 1, id: "tc2", type: "function", function: { name: "write", arguments: '{"p":2}' } },
            ],
          },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const completed = events.filter((e) => e.type === "tool-call")
    expect(completed).toHaveLength(2)
    expect(completed[0]).toMatchObject({ name: "read", args: { p: 1 } })
    expect(completed[1]).toMatchObject({ name: "write", args: { p: 2 } })
  })

  test("maps finish reasons correctly", async () => {
    const testCases: Array<{ reason: string; expected: string }> = [
      { reason: "stop", expected: "stop" },
      { reason: "tool_calls", expected: "tool_calls" },
      { reason: "length", expected: "length" },
      { reason: "content_filter", expected: "error" },
      { reason: "unknown", expected: "error" },
    ]

    for (const { reason, expected } of testCases) {
      const events = await collectOpenAIEvents([
        sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: reason }] }),
        sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
      ])

      const finish = events.find((e) => e.type === "finish")
      expect(finish).toBeDefined()
      if (finish?.type === "finish") {
        expect(finish.reason).toBe(expected)
      }
    }
  })

  test("emits finish with usage data", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 150, completion_tokens: 80 } }),
    ])

    const finish = events.find((e) => e.type === "finish")
    expect(finish).toBeDefined()
    if (finish?.type === "finish") {
      expect(finish.usage).toEqual({ inputTokens: 150, outputTokens: 80 })
    }
  })

  test("emits fallback finish when no usage chunk received", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      "data: [DONE]\n\n",
    ])

    const finish = events.find((e) => e.type === "finish")
    expect(finish).toBeDefined()
    if (finish?.type === "finish") {
      expect(finish.reason).toBe("stop")
      expect(finish.usage).toEqual({ inputTokens: 0, outputTokens: 0 })
    }
  })

  test("handles malformed JSON gracefully", async () => {
    const events = await collectOpenAIEvents([
      "data: {invalid json}\n\n",
      sseChunk({ choices: [{ index: 0, delta: { content: "ok" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(1)
    expect(deltas[0].type === "text-delta" && deltas[0].text).toBe("ok")
  })

  test("handles malformed tool-call arguments", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: 0,
              id: "tc1",
              type: "function",
              function: { name: "broken", arguments: "{not valid json" },
            }],
          },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const completed = events.find((e) => e.type === "tool-call")
    expect(completed).toBeDefined()
    if (completed?.type === "tool-call") {
      expect(completed.args).toEqual({})
    }
  })

  test("skips chunks without choices", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({}),
      sseChunk({ choices: [{ index: 0, delta: { content: "ok" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(1)
  })

  test("handles [DONE] marker", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 5, completion_tokens: 3 } }),
      "data: [DONE]\n\n",
    ])

    const finish = events.find((e) => e.type === "finish")
    expect(finish).toBeDefined()
    if (finish?.type === "finish") {
      expect(finish.reason).toBe("stop")
    }
  })

  test("captures reasoning_content deltas and completes at finish", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { reasoning_content: "AB" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: { reasoning_content: "CD" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: { content: "answer" }, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 3, completion_tokens: 2 } }),
    ])

    const deltas = events.filter((e) => e.type === "reasoning-delta")
    expect(deltas.map((e) => (e.type === "reasoning-delta" ? e.text : ""))).toEqual(["AB", "CD"])

    const completed = events.find((e) => e.type === "reasoning")
    expect(completed).toEqual({ type: "reasoning", text: "ABCD" })
  })

  test("captures reasoning field alias", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { reasoning: "XY" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 1, completion_tokens: 1 } }),
    ])

    const deltas = events.filter((e) => e.type === "reasoning-delta")
    expect(deltas.map((e) => (e.type === "reasoning-delta" ? e.text : ""))).toEqual(["XY"])
    expect(events.find((e) => e.type === "reasoning")).toEqual({ type: "reasoning", text: "XY" })
  })
})

const realFetchOpenAI = globalThis.fetch

const openAIBaseRequest: LLMRequest = {
  model: "gpt-4o",
  systemPrompt: "You are helpful.",
  messages: [{ role: "user", content: "hello" }],
  temperature: 0.7,
}

describe("OpenAIAdapter", () => {
  let adapter: OpenAIAdapter

  beforeEach(() => {
    adapter = new OpenAIAdapter({
      baseURL: "https://api.test.com/v1",
      apiKey: "test-key",
    })
  })

  afterEach(() => {
    globalThis.fetch = realFetchOpenAI
  })

  test("streams text-delta events", async () => {
    const chunks = [
      sseChunk({ choices: [{ index: 0, delta: { content: "Hello" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: { content: " world" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 10, completion_tokens: 5 } }),
      "data: [DONE]\n\n",
    ]

    globalThis.fetch = (async () => mockFetchResponse(chunks)) as typeof fetch

    const stream = await adapter.stream(openAIBaseRequest)
    const events: StreamEvent[] = []
    for await (const e of stream) {
      events.push(e)
    }

    expect(events[0]).toEqual({ type: "text-delta", text: "Hello" })
    expect(events[1]).toEqual({ type: "text-delta", text: " world" })

    const finish = events.find((e) => e.type === "finish")!
    expect(finish.type).toBe("finish")
    if (finish.type === "finish") {
      expect(finish.reason).toBe("stop")
      expect(finish.usage).toEqual({ inputTokens: 10, outputTokens: 5 })
    }
  })

  test("streams tool-call events with argument accumulation", async () => {
    const chunks = [
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: 0,
              id: "tc1",
              type: "function",
              function: { name: "read", arguments: '{"pa' },
            }],
          },
          finish_reason: null,
        }],
      }),
      sseChunk({
        choices: [{
          index: 0,
          delta: { tool_calls: [{ index: 0, function: { arguments: 'th":"/a"}' } }] },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      sseChunk({ usage: { prompt_tokens: 20, completion_tokens: 10 } }),
    ]

    globalThis.fetch = (async () => mockFetchResponse(chunks)) as typeof fetch

    const stream = await adapter.stream(openAIBaseRequest)
    const events: StreamEvent[] = []
    for await (const e of stream) {
      events.push(e)
    }

    const start = events.find((e) => e.type === "tool-call-start")
    expect(start).toEqual({ type: "tool-call-start", id: "tc1", name: "read" })

    const completed = events.find((e) => e.type === "tool-call")
    expect(completed).toEqual({
      type: "tool-call",
      id: "tc1",
      name: "read",
      args: { path: "/a" },
    })

    const finish = events.find((e) => e.type === "finish")!
    if (finish.type === "finish") {
      expect(finish.reason).toBe("tool_calls")
    }
  })

  test("sends correct request body", async () => {
    let capturedBody: Record<string, unknown> = {}

    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse([
        sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
        sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
      ])
    }) as typeof fetch

    const stream = await adapter.stream({
      ...openAIBaseRequest,
      tools: [{ name: "read", description: "Read file", parameters: { type: "object" } }],
      maxTokens: 1000,
    })
    for await (const _ of stream) {}

    expect(capturedBody.model).toBe("gpt-4o")
    expect(capturedBody.stream).toBe(true)
    expect(capturedBody.stream_options).toEqual({ include_usage: true })
    expect(capturedBody.tools).toHaveLength(1)
    expect(capturedBody.max_tokens).toBe(1000)
  })

  test("sends Authorization header with apiKey", async () => {
    let capturedAuth: string | null = null

    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedAuth = new Headers(init.headers as HeadersInit).get("Authorization")
      return mockFetchResponse([
        sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
        sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
      ])
    }) as typeof fetch

    const s = await adapter.stream(openAIBaseRequest)
    for await (const _ of s) {}

    expect(capturedAuth).toBe("Bearer test-key")
  })

  test("throws LLMRequestError on non-OK response", async () => {
    globalThis.fetch = (async () => ({
      ok: false,
      status: 429,
      headers: new Headers(),
      text: async () => "rate limited",
    })) as unknown as typeof fetch

    await expect(adapter.stream(openAIBaseRequest)).rejects.toBeInstanceOf(LLMRequestError)
    await expect(adapter.stream(openAIBaseRequest)).rejects.toMatchObject({ statusCode: 429 })
  })

  test("throws LLMStreamError on null response body", async () => {
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      body: null,
    })) as unknown as typeof fetch

    await expect(adapter.stream(openAIBaseRequest)).rejects.toBeInstanceOf(LLMStreamError)
  })

  test("emits fallback finish when no usage in stream", async () => {
    const chunks = [
      sseChunk({ choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      "data: [DONE]\n\n",
    ]

    globalThis.fetch = (async () => mockFetchResponse(chunks)) as typeof fetch

    const stream = await adapter.stream(openAIBaseRequest)
    const events: StreamEvent[] = []
    for await (const e of stream) {
      events.push(e)
    }

    const finish = events.find((e) => e.type === "finish")!
    if (finish.type === "finish") {
      expect(finish.reason).toBe("stop")
      expect(finish.usage).toEqual({ inputTokens: 0, outputTokens: 0 })
    }
  })

  test("converts internal messages to OpenAI format", async () => {
    let capturedBody: { messages: Array<Record<string, unknown>> } = { messages: [] }

    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse([
        sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
        sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
      ])
    }) as typeof fetch

    const s = await adapter.stream({
      model: "gpt-4o",
      systemPrompt: "sys",
      messages: [
        { role: "user", content: "hello" },
        {
          role: "assistant",
          content: [
            { type: "text", text: "I'll read" },
            { type: "tool_call", id: "tc1", name: "read", args: { path: "/a" } },
          ],
        },
        { role: "tool", toolCallId: "tc1", content: "file content" },
      ],
    })
    for await (const _ of s) {}

    const msgs = capturedBody.messages
    expect(msgs).toHaveLength(4)
    expect(msgs[0].role).toBe("system")
    expect(msgs[1].role).toBe("user")
    expect(msgs[2].role).toBe("assistant")
    expect(msgs[2].tool_calls).toHaveLength(1)
    expect(msgs[3].role).toBe("tool")
    expect(msgs[3].tool_call_id).toBe("tc1")
  })

  test("maps unknown finish_reason to error", async () => {
    const chunks = [
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "content_filter" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ]

    globalThis.fetch = (async () => mockFetchResponse(chunks)) as typeof fetch

    const stream = await adapter.stream(openAIBaseRequest)
    const events: StreamEvent[] = []
    for await (const e of stream) {
      events.push(e)
    }

    const finish = events.find((e) => e.type === "finish")!
    if (finish.type === "finish") {
      expect(finish.reason).toBe("error")
    }
  })
})

describe("proof-derived openai cores", () => {
  test("fallback finish keeps stop when no finish reason ever arrives", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] }),
      "data: [DONE]\n\n",
    ])

    const finish = events.find((e) => e.type === "finish")
    expect(finish).toMatchObject({ type: "finish", reason: "stop" })
    if (finish?.type === "finish") {
      expect(finish.usage).toEqual({ inputTokens: 0, outputTokens: 0 })
    }
  })

  test("tool arguments accumulate across three deltas", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: 0,
              id: "tc1",
              type: "function",
              function: { name: "write", arguments: '{"a":' },
            }],
          },
          finish_reason: null,
        }],
      }),
      sseChunk({
        choices: [{
          index: 0,
          delta: { tool_calls: [{ index: 0, function: { arguments: "1" } }] },
          finish_reason: null,
        }],
      }),
      sseChunk({
        choices: [{
          index: 0,
          delta: { tool_calls: [{ index: 0, function: { arguments: ', "b":2}' } }] },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const completed = events.find((e) => e.type === "tool-call")
    expect(completed).toEqual({
      type: "tool-call",
      id: "tc1",
      name: "write",
      args: { a: 1, b: 2 },
    })
  })

  test("argument delta for unknown index is ignored", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: { tool_calls: [{ index: 5, function: { arguments: "x" } }] },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    expect(events.filter((e) => e.type === "tool-call-delta")).toHaveLength(0)
    expect(events.filter((e) => e.type === "tool-call")).toHaveLength(0)
  })

  test("second start at same index replaces accumulated arguments", async () => {
    const start = (args: string) =>
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: 0,
              id: "tc1",
              type: "function",
              function: { name: "read", arguments: args },
            }],
          },
          finish_reason: null,
        }],
      })

    const events = await collectOpenAIEvents([
      start('{"p":1}'),
      start('{"q":2}'),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const completed = events.filter((e) => e.type === "tool-call")
    expect(completed).toHaveLength(1)
    expect(completed[0]).toMatchObject({ name: "read", args: { q: 2 } })
  })

  test("both reasoning fields concatenate content-field first", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: { reasoning_content: "AB", reasoning: "XY" },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    const deltas = events.filter((e) => e.type === "reasoning-delta")
    expect(deltas.map((e) => (e.type === "reasoning-delta" ? e.text : ""))).toEqual(["AB", "XY"])
    expect(events.find((e) => e.type === "reasoning")).toEqual({ type: "reasoning", text: "ABXY" })
  })

  test("no reasoning events when no reasoning arrives", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({ choices: [{ index: 0, delta: { content: "plain" }, finish_reason: "stop" }] }),
      sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
    ])

    expect(events.filter((e) => e.type === "reasoning-delta")).toHaveLength(0)
    expect(events.filter((e) => e.type === "reasoning")).toHaveLength(0)
  })

  test("user content parts pass through to the wire body", async () => {
    let capturedBody: { messages: Array<Record<string, unknown>> } = { messages: [] }

    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      capturedBody = JSON.parse(init.body as string)
      return mockFetchResponse([
        sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
        sseChunk({ usage: { prompt_tokens: 0, completion_tokens: 0 } }),
      ])
    }) as typeof fetch

    const parts = [
      { type: "text", text: "look" },
      { type: "image_url", image_url: { url: "https://x/y.png" } },
    ]
    const adapter = new OpenAIAdapter({ baseURL: "https://api.test.com/v1" })
    const s = await adapter.stream({
      model: "gpt-4o",
      messages: [{ role: "user", content: parts }],
    })
    for await (const _ of s) {}

    expect(capturedBody.messages[0].content).toEqual(parts)
  })
})

describe("provider-variant chunks (RR-18)", () => {
  test("error chunk throws instead of finishing as stop", async () => {
    await expect(
      collectOpenAIEvents([
        sseChunk({ choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] }),
        sseChunk({ error: { message: "provider exploded", type: "server_error" } }),
      ]),
    ).rejects.toThrow("provider exploded")
  })

  test("string error chunk throws with its text", async () => {
    await expect(
      collectOpenAIEvents([sseChunk({ error: "plain failure" })]),
    ).rejects.toThrow("plain failure")
  })

  test("refusal surfaces as text-delta", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: { refusal: "I cannot do that" },
          finish_reason: "stop",
        }],
      }),
    ])
    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(1)
    expect(deltas[0].type === "text-delta" && deltas[0].text).toBe("I cannot do that")
  })

  test("array content joins text parts into one string delta", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            content: [
              { type: "text", text: "A" },
              { type: "text", text: "B" },
              { type: "image_url", image_url: { url: "https://x" } },
            ],
          },
          finish_reason: "stop",
        }],
      }),
    ])
    const deltas = events.filter((e) => e.type === "text-delta")
    expect(deltas).toHaveLength(1)
    expect(deltas[0].type === "text-delta" && deltas[0].text).toBe("AB")
  })

  test("non-object tool arguments fall back to empty record", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: 0,
              id: "c1",
              function: { name: "f", arguments: "[1,2]" },
            }],
          },
          finish_reason: null,
        }],
      }),
      sseChunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
    ])
    const completed = events.filter((e) => e.type === "tool-call")
    expect(completed).toHaveLength(1)
    expect(completed[0].type === "tool-call" && completed[0].args).toEqual({})
  })

  test("annotations are ignored without extra events", async () => {
    const events = await collectOpenAIEvents([
      sseChunk({
        choices: [{
          index: 0,
          delta: {
            content: "x",
            annotations: [{ type: "url_citation", url: "https://example.com" }],
          },
          finish_reason: "stop",
        }],
      }),
    ])
    expect(events.map((e) => e.type)).toEqual(["text-delta", "finish"])
  })
})
