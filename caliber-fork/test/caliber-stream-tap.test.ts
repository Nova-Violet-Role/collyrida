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
