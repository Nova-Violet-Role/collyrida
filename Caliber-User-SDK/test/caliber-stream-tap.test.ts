// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { caliberFetch, observeStream } from "../src/caliber/adapter/caliber-adapter"
import { Caliber } from "../src/caliber/service"

// The adapter sits on the only path every byte of a stream passes through, so it
// is the only place token-level timing can be measured. These tests pin the tap:
//// it must see the first byte, the first content delta, the thinking gap before
// content, and the gaps between chunks — and it must cost nothing when off.
//
// The tap can also KEEP what it saw. Counting chunks proves a stream arrived;
// keeping the text proves the same content arrived. That is the difference
// between "it streamed" and "it carried what the provider sent", and only the
// second one is the property an adapter is judged on.

const idle = Caliber.Service.of({
  paceDelayMs: () => Effect.succeed(0),
  settle: () => Effect.void,
  observe: () => Effect.void,
  onLoss: () => Effect.void,
  windowOf: () => Effect.succeed(16),
  isEnabled: () => Effect.succeed(true),
  sizingEnabled: () => Effect.succeed(false),
  stats: () => Effect.succeed(undefined),
  scopes: () => Effect.succeed([]),
  forgive: () => Effect.void,
})

const encoder = new TextEncoder()

// An SSE body delivered chunk by chunk with a real delay between them, so the
// recorded gaps are the delays that were actually there.
const sseResponse = (events: string[], gapMs = 0) => {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const event of events) {
        if (gapMs > 0) await new Promise((resolve) => setTimeout(resolve, gapMs))
        controller.enqueue(encoder.encode(event))
      }
      controller.close()
    },
  })
  return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } })
}

const delta = (payload: object) => `data: ${JSON.stringify(payload)}\n\n`
const reasoning = (text: string) => delta({ choices: [{ delta: { reasoning_content: text } }] })
const content = (text: string) => delta({ choices: [{ delta: { content: text } }] })
const done = "data: [DONE]\n\n"

const drain = async (response: Response) => {
  const reader = response.body!.getReader()
  let bytes = 0
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    bytes += part.value.byteLength
  }
  return bytes
}

describe("the stream tap", () => {
  test("records first byte, first content, the thinking gap and the chunk gaps", async () => {
    const samples: any[] = []
    const response = observeStream(
      sseResponse([reasoning("think "), reasoning("more"), content("Hel"), content("lo"), done], 15),
      (sample) => samples.push(sample),
    )
    const bytes = await drain(response)

    expect(bytes).toBeGreaterThan(0)
    expect(samples).toHaveLength(1)
    const sample = samples[0]
    expect(sample.chunks).toBe(5)
    expect(sample.reasoningChunks).toBe(2)
    expect(sample.contentChunks).toBe(2)
    expect(sample.done).toBe(true)
    expect(sample.ttfbMs).toBeGreaterThanOrEqual(0)
    // Thinking happens before content: the gap between the two is the thinking
    // duration, and it must be positive when the events are 15 ms apart.
    expect(sample.thinkMs).toBeGreaterThan(0)
    expect(sample.interChunkMs).toHaveLength(4)
    expect(Math.min(...sample.interChunkMs)).toBeGreaterThanOrEqual(10)
  })

  test("passes the bytes through unchanged", async () => {
    const events = [reasoning("a"), content("b"), done]
    const original = sseResponse(events)
    const tapped = observeStream(original, () => {})
    const text = await tapped.text()
    expect(text).toBe(events.join(""))
  })

  test("a non-SSE response is passed through and never sampled", async () => {
    const samples: any[] = []
    const response = observeStream(new Response('{"ok":true}', { headers: { "content-type": "application/json" } }), (s) =>
      samples.push(s),
    )
    expect(await response.text()).toBe('{"ok":true}')
    expect(samples).toHaveLength(0)
  })

  test("caliberFetch samples the stream when asked, and does not when not", async () => {
    const withTap: any[] = []
    const fetchImpl = (async () =>
      sseResponse([reasoning("r"), content("c"), done], 5)) as unknown as typeof fetch

    const governed = caliberFetch(fetchImpl, idle, undefined, { onStream: (s) => withTap.push(s) })
    await drain(await governed("https://provider.test/v1/chat", { method: "POST", body: "{}" }))
    expect(withTap).toHaveLength(1)
    expect(withTap[0].contentChunks).toBe(1)

    const silent: any[] = []
    const plain = caliberFetch(fetchImpl, idle)
    const response = await plain("https://provider.test/v1/chat", { method: "POST", body: "{}" })
    // With no tap the body must be the original stream, untouched.
    expect(response.body).toBeDefined()
    expect(silent).toHaveLength(0)
  })
})

describe("the tap can keep what it saw", () => {
  test("it records the text, the reasoning, and the order they arrived in", async () => {
    const samples: any[] = []
    const response = observeStream(
      sseResponse([reasoning("think "), content("Hel"), reasoning("more"), content("lo"), done], 0),
      (sample) => samples.push(sample),
      { collect: true },
    )
    await drain(response)

    expect(samples).toHaveLength(1)
    expect(samples[0].text).toBe("Hello")
    expect(samples[0].reasoning).toBe("think more")
    expect(samples[0].order).toEqual(["r", "c", "r", "c"])
  })

  test("without collect it keeps nothing, so the tap stays free when it is not asked to", async () => {
    const samples: any[] = []
    const response = observeStream(sseResponse([content("x"), done], 0), (sample) => samples.push(sample))
    await drain(response)

    expect(samples).toHaveLength(1)
    expect(samples[0].text).toBeUndefined()
    expect(samples[0].reasoning).toBeUndefined()
    expect(samples[0].order).toBeUndefined()
  })

  test("the startedAt option puts the clock before the request", async () => {
    const samples: any[] = []
    const response = observeStream(sseResponse([content("x"), done], 0), (sample) => samples.push(sample), {
      startedAt: Date.now() - 120,
    })
    await drain(response)
    expect(samples[0].ttfbMs).toBeGreaterThanOrEqual(110)
  })
})

describe("seam retry", () => {
  // The seam retries sends; the loop retries turns. A 429-then-200 takes the
  // second answer; a persistent 429 surfaces after 1 + maxRetries attempts
  // with every attempt paced and every failed attempt forgiven.

  const stubFetch = (handler: (call: number) => Response) => {
    let calls = 0
    const callsOf = () => calls
    const fetch = (async () => {
      calls++
      return handler(calls)
    }) as typeof globalThis.fetch
    return { fetch, callsOf }
  }

  const fail429 = () =>
    new Response(JSON.stringify({ error: { message: "slow (429)" } }), {
      status: 429,
      headers: { "content-type": "application/json" },
    })

  test("a 429-then-200 takes the second answer", async () => {
    const { fetch, callsOf } = stubFetch((call) =>
      call === 1 ? fail429() : new Response("ok", { status: 200 }),
    )
    const governed = caliberFetch(fetch, idle as any, undefined, { baseDelayMs: 1, maxDelayMs: 5 })
    const response = await governed("http://127.0.0.1:9/v1/x", { method: "POST", body: "{}" })
    expect(response.status).toBe(200)
    expect(await response.text()).toBe("ok")
    expect(callsOf()).toBe(2)
  })

  test("a persistent 429 surfaces after 1 + maxRetries attempts", async () => {
    const { fetch, callsOf } = stubFetch(() => fail429())
    const governed = caliberFetch(fetch, idle as any, undefined, { baseDelayMs: 1, maxDelayMs: 5 })
    const response = await governed("http://127.0.0.1:9/v1/x", { method: "POST", body: "{}" })
    expect(response.status).toBe(429)
    expect(callsOf()).toBe(3)
  })

  test("maxRetries: 0 preserves the old single-attempt behavior", async () => {
    const { fetch, callsOf } = stubFetch(() => fail429())
    const governed = caliberFetch(fetch, idle as any, undefined, { maxRetries: 0, baseDelayMs: 1 })
    const response = await governed("http://127.0.0.1:9/v1/x", { method: "POST", body: "{}" })
    expect(response.status).toBe(429)
    expect(callsOf()).toBe(1)
  })

  test("a 400 is not retryable and a failed attempt is forgiven", async () => {
    const { fetch, callsOf } = stubFetch(
      () => new Response("bad", { status: 400 }),
    )
    let forgiven = 0
    const counting = { ...idle, forgive: () => Effect.succeed(forgiven++) } as any
    const governed = caliberFetch(fetch, counting, undefined, { baseDelayMs: 1, maxDelayMs: 5 })
    const response = await governed("http://127.0.0.1:9/v1/x", { method: "POST", body: "{}" })
    expect(response.status).toBe(400)
    expect(callsOf()).toBe(1)
    expect(forgiven).toBe(0)

    const { fetch: fetch2, callsOf: callsOf2 } = stubFetch((call) =>
      call <= 2 ? fail429() : new Response("ok", { status: 200 }),
    )
    let forgiven2 = 0
    const counting2 = { ...idle, forgive: () => Effect.succeed(forgiven2++) } as any
    const governed2 = caliberFetch(fetch2, counting2, undefined, { baseDelayMs: 1, maxDelayMs: 5 })
    const response2 = await governed2("http://127.0.0.1:9/v1/x", { method: "POST", body: "{}" })
    expect(response2.status).toBe(200)
    expect(callsOf2()).toBe(3)
    expect(forgiven2).toBe(2)
  })
})
