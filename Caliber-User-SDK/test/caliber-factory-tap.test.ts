// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { createCaliber, resetCaliberService } from "../src/caliber/adapter/provider"

// A measurement a consumer cannot turn on is a measurement only a test script
// can take. The factory builds its own fetch, so the tap has to be an option of
// the factory — wrapping its output from outside lands on a fetch nothing uses.
//
// The second claim here is about the clock: ttfb must be measured from before
// the request, not from when the response object appeared, or every run reports
// a zero that is an artifact of the instrument rather than a fast provider.

const sse = (events: string[], gapMs = 0) => {
  const encoder = new TextEncoder()
  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        for (const event of events) {
          if (gapMs > 0) await new Promise((resolve) => setTimeout(resolve, gapMs))
          controller.enqueue(encoder.encode(event))
        }
        controller.close()
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  )
}

const delta = (payload: object) => `data: ${JSON.stringify(payload)}\n\n`
const reasoning = (text: string) => delta({ choices: [{ delta: { reasoning_content: text } }] })
const content = (text: string) => delta({ choices: [{ delta: { content: text } }] })
const done = "data: [DONE]\n\n"

// A fake SDK that behaves like a real one: it SENDS with the fetch it was given
// and turns the SSE body into deltas. A fixture that hardcodes its stream never
// touches the fetch, so it could never show whether the tap was installed.
const upstreamThatStreams = () => (settings: { fetch?: typeof fetch }) => ({
  languageModel: (id: string) => ({
    specificationVersion: "v3",
    modelId: id,
    provider: "probe",
    doGenerate: async () => ({ content: [] }),
    doStream: async () => {
      const send = settings.fetch ?? fetch
      const response = await send("https://probe.test/v1/chat/completions", { method: "POST", body: "{}" })
      const text = await response.text()
      const parts: any[] = []
      for (const line of text.split("\n")) {
        if (!line.startsWith("data:")) continue
        const payload = line.slice(5).trim()
        if (payload === "[DONE]") continue
        try {
          const piece = JSON.parse(payload).choices?.[0]?.delta
          if (piece?.reasoning_content) parts.push({ type: "reasoning-delta", textDelta: piece.reasoning_content })
          if (piece?.content) parts.push({ type: "text-delta", textDelta: piece.content })
        } catch {}
      }
      return {
        stream: new ReadableStream({
          start(controller) {
            for (const part of parts) controller.enqueue(part)
            controller.close()
          },
        }),
        usage: Promise.resolve({}),
      }
    },
  }),
})

const drain = async (stream: ReadableStream<any>) => {
  const reader = stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
  }
}

const streamingFetch = (gapMs: number) =>
  (async () =>
    sse([reasoning("r"), content("c"), done], gapMs)) as unknown as typeof fetch

describe("the factory carries the stream tap", () => {
  test("onStream reaches the factory's own fetch and reports a sample", async () => {
    resetCaliberService()
    const samples: any[] = []
    const provider = createCaliber({
      name: "tap-probe",
      upstream: upstreamThatStreams() as any,
      fetch: streamingFetch(5),
      onStream: (sample) => samples.push(sample),
    })

    const result = await (provider.languageModel("probe") as any).doStream({ prompt: [] })
    await drain(result.stream)

    expect(samples).toHaveLength(1)
    expect(samples[0].chunks).toBe(3)
    expect(samples[0].contentChunks).toBe(1)
    expect(samples[0].reasoningChunks).toBe(1)
    expect(samples[0].done).toBe(true)
  })

  test("without onStream the body is untouched and nothing is sampled", async () => {
    resetCaliberService()
    const samples: any[] = []
    const provider = createCaliber({
      name: "tap-probe",
      upstream: upstreamThatStreams() as any,
      fetch: streamingFetch(0),
    })
    const result = await (provider.languageModel("probe") as any).doStream({ prompt: [] })
    await drain(result.stream)
    expect(samples).toHaveLength(0)
  })
})

describe("ttfb is measured from the request, not from the response", () => {
  test("a slow provider produces a ttfb that reflects the wait", async () => {
    resetCaliberService()
    const samples: any[] = []
    const slowFetch = (async () => {
      await new Promise((resolve) => setTimeout(resolve, 60))
      return sse([content("x"), done], 0)
    }) as unknown as typeof fetch

    const provider = createCaliber({
      name: "ttfb-probe",
      upstream: upstreamThatStreams() as any,
      fetch: slowFetch,
      onStream: (sample) => samples.push(sample),
    })
    const result = await (provider.languageModel("probe") as any).doStream({ prompt: [] })
    await drain(result.stream)

    expect(samples).toHaveLength(1)
    // 60 ms of provider latency must show up. A tap that started its clock after
    // the response object existed would report near zero here.
    expect(samples[0].ttfbMs).toBeGreaterThanOrEqual(45)
  })
})
