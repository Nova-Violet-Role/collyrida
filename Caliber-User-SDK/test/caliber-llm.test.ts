// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { parseSSEStream } from "../src/caliber/llm/sse-parser"
import { DefaultLLMStream } from "../src/caliber/llm/stream"
import { RetryLLMAdapter } from "../src/caliber/llm/retry-adapter"
import { MockLLMAdapter } from "./helpers/mock-adapter"
import { LLMRequestError, parseRetryAfterMs } from "../src/caliber/errors"
import type { LLMAdapter, LLMRequest, LLMStream, StreamEvent } from "../src/caliber/llm/types"

function toStream(text: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(text))
      controller.close()
    },
  })
}

function toChunkedStream(chunks: string[]): ReadableStream<Uint8Array> {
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

async function collect(stream: ReadableStream<Uint8Array>): Promise<string[]> {
  const results: string[] = []
  for await (const data of parseSSEStream(stream)) {
    results.push(data)
  }
  return results
}

async function* generate(events: StreamEvent[]): AsyncIterable<StreamEvent> {
  for (const e of events) {
    yield e
  }
}

describe("parseSSEStream", () => {
  test("yields data from SSE lines", async () => {
    const stream = toStream('data: {"text":"hello"}\n\ndata: {"text":"world"}\n\n')
    const results = await collect(stream)
    expect(results).toEqual(['{"text":"hello"}', '{"text":"world"}'])
  })

  test("skips DONE marker", async () => {
    const stream = toStream('data: {"a":1}\n\ndata: [DONE]\n\n')
    const results = await collect(stream)
    expect(results).toEqual(['{"a":1}'])
  })

  test("skips non-data lines", async () => {
    const stream = toStream(': comment\n\nevent: ping\n\ndata: {"ok":true}\n\n')
    const results = await collect(stream)
    expect(results).toEqual(['{"ok":true}'])
  })

  test("handles data split across chunks", async () => {
    const stream = toChunkedStream(['data: {"pa', 'rt":"1"}\n\ndata: {"part":"2"}\n\n'])
    const results = await collect(stream)
    expect(results).toEqual(['{"part":"1"}', '{"part":"2"}'])
  })

  test("returns empty for empty stream", async () => {
    const stream = toStream("")
    const results = await collect(stream)
    expect(results).toEqual([])
  })

  test("trims whitespace from data values", async () => {
    const stream = toStream('data:   {"trimmed":true}  \n\n')
    const results = await collect(stream)
    expect(results).toEqual(['{"trimmed":true}'])
  })

  test("handles stream with no trailing newline", async () => {
    const stream = toStream('data: {"last":true}\n')
    const results = await collect(stream)
    expect(results).toEqual(['{"last":true}'])
  })
})

describe("DefaultLLMStream", () => {
  test("iterates stream events", async () => {
    const events: StreamEvent[] = [
      { type: "text-delta", text: "hello" },
      { type: "text-delta", text: " world" },
      {
        type: "finish",
        reason: "stop",
        usage: { inputTokens: 10, outputTokens: 5 },
      },
    ]
    const stream = new DefaultLLMStream(generate(events))
    const collected: StreamEvent[] = []
    for await (const event of stream) {
      collected.push(event)
    }
    expect(collected).toHaveLength(3)
    expect(collected[0]).toEqual({ type: "text-delta", text: "hello" })
  })

  test("resolves usage and finishReason from finish event", async () => {
    const stream = new DefaultLLMStream(
      generate([
        { type: "text-delta", text: "hi" },
        {
          type: "finish",
          reason: "tool_calls",
          usage: { inputTokens: 50, outputTokens: 20 },
        },
      ]),
    )
    for await (const _ of stream) {
      // drain
    }
    const usage = await stream.usage
    const reason = await stream.finishReason
    expect(usage).toEqual({ inputTokens: 50, outputTokens: 20 })
    expect(reason).toBe("tool_calls")
  })

  test("provides fallback defaults when no finish event", async () => {
    const stream = new DefaultLLMStream(generate([{ type: "text-delta", text: "no finish" }]))
    for await (const _ of stream) {
      // drain
    }
    const usage = await stream.usage
    const reason = await stream.finishReason
    expect(usage).toEqual({ inputTokens: 0, outputTokens: 0 })
    expect(reason).toBe("error")
  })

  test("throws on second iteration attempt", async () => {
    const stream = new DefaultLLMStream(
      generate([
        {
          type: "finish",
          reason: "stop",
          usage: { inputTokens: 0, outputTokens: 0 },
        },
      ]),
    )
    for await (const _ of stream) {
      // drain
    }
    expect(() => {
      stream[Symbol.asyncIterator]()
    }).toThrow("LLMStream can only be iterated once")
  })
})

const baseRequest: LLMRequest = {
  model: "gpt-4o",
  systemPrompt: "test",
  messages: [{ role: "user", content: "hi" }],
}

function makeFailingAdapter(
  failures: number,
  statusCode: number,
  body: string,
  successText = "ok",
): LLMAdapter {
  let callCount = 0
  const mock = new MockLLMAdapter()
  mock.addResponse({ text: successText })

  return {
    stream: async (request: LLMRequest): Promise<LLMStream> => {
      callCount++
      if (callCount <= failures) {
        if (statusCode > 0) {
          throw new LLMRequestError(statusCode, body)
        }
        throw new Error(body)
      }
      return mock.stream(request)
    },
  }
}

class TestRetryAdapter extends RetryLLMAdapter {
  protected override sleep(_ms: number): Promise<void> {
    return Promise.resolve()
  }
}

async function collectText(stream: LLMStream): Promise<string> {
  let text = ""
  for await (const e of stream) {
    if (e.type === "text-delta") text += e.text
  }
  return text
}

describe("RetryLLMAdapter", () => {
  test("passes through on first success", async () => {
    const inner = new MockLLMAdapter()
    inner.addResponse({ text: "hello" })

    const adapter = new TestRetryAdapter(inner)
    const stream = await adapter.stream(baseRequest)

    expect(await collectText(stream)).toBe("hello")
  })

  test("retries on 429 and succeeds", async () => {
    const inner = makeFailingAdapter(1, 429, "rate limited")
    const adapter = new TestRetryAdapter(inner)

    const stream = await adapter.stream(baseRequest)

    expect(await collectText(stream)).toBe("ok")
  })

  test("retries on 500 and succeeds on third attempt", async () => {
    const inner = makeFailingAdapter(2, 500, "server error")
    const adapter = new TestRetryAdapter(inner)

    const stream = await adapter.stream(baseRequest)

    expect(await collectText(stream)).toBe("ok")
  })

  test("throws after maxRetries exhausted", async () => {
    const inner = makeFailingAdapter(5, 500, "down")
    const adapter = new TestRetryAdapter(inner, { maxRetries: 2 })

    await expect(adapter.stream(baseRequest)).rejects.toThrow(
      "LLM request failed (500): down",
    )
  })

  test("does not retry non-retryable errors (400)", async () => {
    const inner = makeFailingAdapter(1, 400, "bad request")

    const retries: number[] = []
    const adapter = new TestRetryAdapter(inner, {
      onRetry: (attempt) => retries.push(attempt),
    })

    await expect(adapter.stream(baseRequest)).rejects.toThrow(
      "LLM request failed (400): bad request",
    )
    expect(retries).toHaveLength(0)
  })

  test("does not retry errors without status code", async () => {
    const inner = makeFailingAdapter(1, 0, "Network error")
    const adapter = new TestRetryAdapter(inner)

    await expect(adapter.stream(baseRequest)).rejects.toThrow("Network error")
  })

  test("calls onRetry callback with correct info", async () => {
    const inner = makeFailingAdapter(2, 503, "unavailable")
    const retries: Array<{ attempt: number; delay: number }> = []

    const adapter = new TestRetryAdapter(inner, {
      baseDelay: 100,
      onRetry: (attempt, _error, delay) => retries.push({ attempt, delay }),
    })

    await adapter.stream(baseRequest)

    expect(retries).toHaveLength(2)
    expect(retries[0].attempt).toBe(1)
    expect(retries[1].attempt).toBe(2)
    expect(retries[1].delay).toBeGreaterThan(retries[0].delay)
  })

  test("respects custom isRetryable predicate", async () => {
    const inner = makeFailingAdapter(1, 0, "custom error")

    const adapter = new TestRetryAdapter(inner, {
      isRetryable: (err) => err.message.includes("custom"),
    })

    const stream = await adapter.stream(baseRequest)

    expect(await collectText(stream)).toBe("ok")
  })

  test("caps delay at maxDelay", async () => {
    const inner = makeFailingAdapter(3, 429, "slow down")
    const delays: number[] = []

    const adapter = new TestRetryAdapter(inner, {
      baseDelay: 10000,
      maxDelay: 15000,
      onRetry: (_attempt, _error, delay) => delays.push(delay),
    })

    await adapter.stream(baseRequest)

    for (const d of delays) {
      expect(d).toBeLessThanOrEqual(15000)
    }
  })

  test("retries on 503 from retryableStatuses", async () => {
    const inner = makeFailingAdapter(1, 503, "service unavailable")
    const adapter = new TestRetryAdapter(inner)

    const stream = await adapter.stream(baseRequest)

    expect(await collectText(stream)).toBe("ok")
  })
})

describe("proof-derived retry choice", () => {
  test("first status code wins when a message carries two", async () => {
    let calls = 0
    const mock = new MockLLMAdapter()
    mock.addResponse({ text: "ok" })
    const inner: LLMAdapter = {
      stream: async (request) => {
        calls++
        if (calls === 1) throw new Error("(429) then (500)")
        return mock.stream(request)
      },
    }
    const adapter = new TestRetryAdapter(inner)

    const stream = await adapter.stream(baseRequest)

    expect(await collectText(stream)).toBe("ok")
    expect(calls).toBe(2)
  })

  test("custom false beats a retryable status", async () => {
    const inner = makeFailingAdapter(1, 503, "unavailable")
    const retries: number[] = []
    const adapter = new TestRetryAdapter(inner, {
      isRetryable: () => false,
      onRetry: (attempt) => retries.push(attempt),
    })

    await expect(adapter.stream(baseRequest)).rejects.toThrow("503")
    expect(retries).toHaveLength(0)
  })

  test("maxRetries zero means a single attempt", async () => {
    const inner = makeFailingAdapter(5, 500, "down")
    const retries: number[] = []
    const adapter = new TestRetryAdapter(inner, {
      maxRetries: 0,
      onRetry: (attempt) => retries.push(attempt),
    })

    await expect(adapter.stream(baseRequest)).rejects.toThrow("500")
    expect(retries).toHaveLength(0)
  })
})

describe("retry predicate corpus (RR-01)", () => {
  class CountingFailAdapter {
    calls = 0
    constructor(private readonly message: string) {}
    async stream(_request: unknown): Promise<never> {
      this.calls++
      throw new Error(this.message)
    }
  }

  async function attemptsFor(message: string): Promise<number> {
    const inner = new CountingFailAdapter(message)
    const adapter = new TestRetryAdapter(inner as never, { maxRetries: 2 })
    await expect(adapter.stream(baseRequest)).rejects.toThrow()
    return inner.calls
  }

  test("status inside a JSON error body retries", async () => {
    expect(
      await attemptsFor('LLM request failed: {"error":"(503) overloaded"}'),
    ).toBe(3)
  })

  test("first paren status wins over a later retryable one", async () => {
    expect(await attemptsFor("(400) bad request, later (503)")).toBe(1)
  })

  test("non-digit parens are skipped to the next paren group", async () => {
    expect(await attemptsFor("(abc) (429) slow down")).toBe(3)
  })

  test("unterminated paren never retries", async () => {
    expect(await attemptsFor("failed (503")).toBe(1)
  })

  test("empty parens are skipped to a later status", async () => {
    expect(await attemptsFor("() (500)")).toBe(3)
  })

  test("nested parens find the inner status", async () => {
    expect(await attemptsFor("((503))")).toBe(3)
  })

  test("zero status never retries", async () => {
    expect(await attemptsFor("(0)")).toBe(1)
  })

  test("unlisted large status never retries", async () => {
    expect(await attemptsFor("(123456) weird")).toBe(1)
  })

  test("plain text without parens never retries", async () => {
    expect(await attemptsFor("Service Unavailable")).toBe(1)
  })
})

describe("parseSSEStream boundary splits (RR-10)", () => {
  const enc = new TextEncoder()
  const streamOf = (chunks: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(enc.encode(c))
        controller.close()
      },
    })
  const collect = async (chunks: string[]): Promise<string[]> => {
    const out: string[] = []
    for await (const s of parseSSEStream(streamOf(chunks))) out.push(s)
    return out
  }

  test("every two-chunk split yields the same events", async () => {
    const payload = 'data: {"a":1}\ndata: {"b":2}\ndata: [DONE]\n'
    for (let i = 0; i <= payload.length; i++) {
      expect(await collect([payload.slice(0, i), payload.slice(i)])).toEqual([
        '{"a":1}',
        '{"b":2}',
      ])
    }
  })

  test("one-byte chunks yield the same events", async () => {
    const payload = 'data: {"a":1}\ndata: {"b":2}\n'
    expect(await collect([...payload])).toEqual(['{"a":1}', '{"b":2}'])
  })

  test("unterminated final line is flushed at EOF", async () => {
    expect(await collect(['data: {"a":1}'])).toEqual(['{"a":1}'])
    expect(await collect(['data: {"a":1}\ndata: {"b":2}'])).toEqual([
      '{"a":1}',
      '{"b":2}',
    ])
  })

  test("data: without a following space still parses", async () => {
    expect(await collect(['data:{"a":1}\n'])).toEqual(['{"a":1}'])
  })

  test("CRLF line endings parse", async () => {
    expect(await collect(['data: {"a":1}\r\ndata: [DONE]\r\n'])).toEqual([
      '{"a":1}',
    ])
  })

  test("multi-byte characters split across chunks decode intact", async () => {
    const full = enc.encode('data: {"x":"café"}\n')
    const cut = full.findIndex((b) => b === 0xc3) + 1
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(full.slice(0, cut))
        c.enqueue(full.slice(cut))
        c.close()
      },
    })
    const out: string[] = []
    for await (const s of parseSSEStream(stream)) out.push(s)
    expect(out).toEqual(['{"x":"café"}'])
  })
})

describe("retry timing corpus (RR-15)", () => {
  const request: LLMRequest = {
    model: "m",
    systemPrompt: "",
    messages: [{ role: "user", content: "hi" }],
  }

  function successStream(): LLMStream {
    return new DefaultLLMStream(
      (async function* () {
        yield {
          type: "finish",
          reason: "stop",
          usage: { inputTokens: 0, outputTokens: 0 },
        }
      })(),
    )
  }

  test("jitter stays in the 0.85 to 1.15 band and delay caps", async () => {
    const original = Math.random
    try {
      const delaysFor = async (randomValue: number) => {
        Math.random = () => randomValue
        const delays: number[] = []
        const inner: LLMAdapter = {
          stream: async () => {
            throw new LLMRequestError(429, "slow down")
          },
        }
        const adapter = new TestRetryAdapter(inner, {
          maxRetries: 3,
          baseDelay: 100,
          maxDelay: 250,
          onRetry: (_attempt, _error, delay) => delays.push(delay),
        })
        await expect(adapter.stream(request)).rejects.toThrow()
        return delays
      }
      const low = await delaysFor(0)
      const high = await delaysFor(0.999999)
      expect(low[0]).toBeCloseTo(85, 5)
      expect(low[1]).toBeCloseTo(170, 5)
      expect(high[0]).toBeGreaterThan(114)
      expect(high[0]).toBeLessThan(115)
      expect(high[2]).toBe(250)
    } finally {
      Math.random = original
    }
  })

  test("mid-stream failure is not retried and partial events stand", async () => {
    let calls = 0
    const retries: number[] = []
    const inner: LLMAdapter = {
      stream: async () => {
        calls++
        return new DefaultLLMStream(
          (async function* () {
            yield { type: "text-delta", text: "part" }
            throw new Error("stream died (503)")
          })(),
        )
      },
    }
    const adapter = new TestRetryAdapter(inner, {
      maxRetries: 3,
      baseDelay: 1,
      onRetry: (attempt) => retries.push(attempt),
    })
    const stream = await adapter.stream(request)
    const seen: string[] = []
    await expect(
      (async () => {
        for await (const event of stream) seen.push(event.type)
      })(),
    ).rejects.toThrow("stream died (503)")
    expect(seen).toEqual(["text-delta"])
    expect(calls).toBe(1)
    expect(retries).toEqual([])
  })

  test("Retry-After hint raises the delay floor", async () => {
    let calls = 0
    const delays: number[] = []
    const inner: LLMAdapter = {
      stream: async () => {
        calls++
        if (calls === 1) {
          throw new LLMRequestError(429, "slow down", 5000)
        }
        return successStream()
      },
    }
    const adapter = new TestRetryAdapter(inner, {
      maxRetries: 1,
      baseDelay: 10,
      maxDelay: 30000,
      onRetry: (_attempt, _error, delay) => delays.push(delay),
    })
    await adapter.stream(request)
    expect(calls).toBe(2)
    expect(delays).toEqual([5000])
  })

  test("Retry-After below calculated delay does not shorten it", async () => {
    const original = Math.random
    try {
      Math.random = () => 0
      let calls = 0
      const delays: number[] = []
      const inner: LLMAdapter = {
        stream: async () => {
          calls++
          if (calls === 1) {
            throw new LLMRequestError(503, "busy", 200)
          }
          return successStream()
        },
      }
      const adapter = new TestRetryAdapter(inner, {
        maxRetries: 1,
        baseDelay: 1000,
        maxDelay: 30000,
        onRetry: (_attempt, _error, delay) => delays.push(delay),
      })
      await adapter.stream(request)
      expect(delays).toEqual([850])
    } finally {
      Math.random = original
    }
  })

  test("parseRetryAfterMs handles seconds, dates, and garbage", () => {
    expect(parseRetryAfterMs("2")).toBe(2000)
    expect(parseRetryAfterMs(" 3 ")).toBe(3000)
    expect(parseRetryAfterMs(null)).toBeUndefined()
    expect(parseRetryAfterMs("")).toBeUndefined()
    expect(parseRetryAfterMs("soon")).toBeUndefined()
    const now = Date.parse("Wed, 01 Jan 2025 00:00:00 GMT")
    const future = new Date(now + 4000).toUTCString()
    expect(parseRetryAfterMs(future, now)).toBe(4000)
    const past = new Date(now - 4000).toUTCString()
    expect(parseRetryAfterMs(past, now)).toBe(0)
  })
})
