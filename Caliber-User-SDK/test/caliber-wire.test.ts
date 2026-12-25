// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createServer, type IncomingMessage, type Server } from "node:http"
import * as compatibleModule from "@ai-sdk/openai-compatible"
import { Effect } from "effect"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible"
import { resetCaliberService } from "../src/caliber/adapter/provider"

// The claim this file earns, and nothing wider: a governed request crosses a
// real socket, and two requests issued together do not ARRIVE together. The
// arrival time is recorded by the SERVER, never by the client — a client that
// sleeps and reports its own clock proves only that it slept.

interface Arrival {
  readonly at: number
  readonly body: string
}

const chatResponse = JSON.stringify({
  id: "chatcmpl-1",
  object: "chat.completion",
  created: 0,
  model: "test-model",
  choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
})

const collectingServer = async (): Promise<{ server: Server; url: string; arrivals: Arrival[] }> => {
  const arrivals: Arrival[] = []
  const server = createServer((req: IncomingMessage, res) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk: Buffer) => chunks.push(chunk))
    req.on("end", () => {
      arrivals.push({ at: performance.now(), body: Buffer.concat(chunks).toString("utf8") })
      res.writeHead(200, { "content-type": "application/json" })
      res.end(chatResponse)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (typeof address !== "object" || address === null) throw new Error("the test server did not bind")
  return { server, url: `http://127.0.0.1:${address.port}/v1`, arrivals }
}

const call = (model: { doGenerate: (options: any) => PromiseLike<any> }) =>
  model.doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
  })

const rawCompatibleFactory = (() => {
  const entry = Object.entries(compatibleModule).find(([key]) => key.startsWith("create"))
  if (!entry) throw new Error("@ai-sdk/openai-compatible exposes no export starting with `create`")
  return entry[1] as (settings: any) => any
})()

// The knobs, not a mock: 30000 tokens/min with no burst makes a small request
// cost roughly 1.2s of pace — measurable on a socket, well under the 10s cap,
// and fast enough that three tests stay under a few seconds.
//
// Only these keys are touched and only these are restored. Replacing
// `process.env` wholesale is not a restore: it drops whatever the rest of the
// suite set, and a test that passes alone then fails in the full run.
const TOUCHED = [
  "OPENCODE_CALIBER",
  "OPENCODE_CALIBER_SUSTAINABLE_TPM",
  "OPENCODE_CALIBER_BURST",
  "OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED",
] as const

const saved = new Map<string, string | undefined>()

beforeEach(() => {
  for (const key of TOUCHED) saved.set(key, process.env[key])
  delete process.env.OPENCODE_CALIBER
  process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "30000"
  process.env.OPENCODE_CALIBER_BURST = "0"
  process.env.OPENCODE_CALIBER_INTERACTIVE_NEVER_PACED = "false"
  resetCaliberService()
})

afterEach(() => {
  for (const key of TOUCHED) {
    const previous = saved.get(key)
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  }
  saved.clear()
  resetCaliberService()
})

describe("the governed request on a wire", () => {
  test("two concurrent calls arrive at the server spaced, not together", async () => {
    const { server, url, arrivals } = await collectingServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "wire-governed",
        baseURL: url,
        apiKey: "test-key",
      })
      const model = provider.languageModel("test-model")

      await Promise.all([call(model), call(model)])

      expect(arrivals).toHaveLength(2)
      const gap = Math.abs(arrivals[1]!.at - arrivals[0]!.at)
      // The governor's pace for this body is roughly 0.7s; 300ms is far enough
      // below it to survive scheduler jitter and far enough above an ungoverned
      // send to be a real distinction.
      expect(gap).toBeGreaterThan(300)
    } finally {
      server.close()
    }
  }, 30_000)

  test("both governed requests carry a well-formed body", async () => {
    const { server, url, arrivals } = await collectingServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "wire-governed",
        baseURL: url,
        apiKey: "test-key",
      })
      await Promise.all([call(provider.languageModel("test-model")), call(provider.languageModel("test-model"))])

      expect(arrivals).toHaveLength(2)
      for (const arrival of arrivals) {
        const body = JSON.parse(arrival.body)
        expect(body.model).toBe("test-model")
        expect(body.messages).toBeDefined()
      }
    } finally {
      server.close()
    }
  }, 30_000)

  test("the control: the same two calls without the governor arrive together", async () => {
    const { server, url, arrivals } = await collectingServer()
    try {
      const raw = rawCompatibleFactory({ baseURL: url, apiKey: "test-key" })
      const model = raw.languageModel("test-model")

      await Promise.all([call(model), call(model)])

      expect(arrivals).toHaveLength(2)
      const gap = Math.abs(arrivals[1]!.at - arrivals[0]!.at)
      // Ungoverned transport has no reason to space anything: the two requests
      // leave as fast as the socket accepts them.
      expect(gap).toBeLessThan(300)
    } finally {
      server.close()
    }
  }, 30_000)
})

// `caliberFetch` is reached when the provider keeps the fetch it was given. The
// model-level path is separate: an SDK that replaces its own fetch never calls
// it, so `governedModel` paces there instead.
//
// The governor's bucket already spaces concurrent calls at ordinary rates: each
// `paceDelayMs` charges the bucket, so the second caller sees a larger deficit
// and waits longer. That is a different mechanism from the queue, and it hides
// the queue's contribution. The queue's own job appears when the delay is
// CONSTANT — at the cap, where every caller is told the same number. So this
// test fixes the pace to one value and asks only what the scheduler does with it.
describe("the governed model path", () => {
  const fixedPace = (paceMs: number) => ({
    paceDelayMs: () => Effect.succeed(paceMs),
    observe: () => Effect.void,
    onLoss: () => Effect.void,
    isEnabled: () => Effect.succeed(true),
    windowOf: () => Effect.succeed(0),
    sizingEnabled: () => Effect.succeed(false),
    stats: () => Effect.succeed(undefined),
    scopes: () => Effect.succeed([]),
  })

  const recordingModel = (departures: number[]) => ({
    doGenerate: async (_options: any) => {
      departures.push(performance.now())
      return { text: "ok" }
    },
    doStream: async (_options: any) => ({ stream: [] }),
  })

  test("a constant pace becomes spacing: two concurrent calls depart apart", async () => {
    const { governedModel } = await import("../src/caliber/adapter/caliber-adapter")
    const departures: number[] = []
    const governed = governedModel(recordingModel(departures), fixedPace(400) as any, {
      tin: "bulk",
      flow: "model-path",
    })

    await Promise.all([governed.doGenerate({ prompt: [] }), governed.doGenerate({ prompt: [] })])

    expect(departures).toHaveLength(2)
    expect(Math.abs(departures[1]! - departures[0]!)).toBeGreaterThan(300)
  }, 30_000)

  test("the control: the same constant pace slept without reserving leaves together", async () => {
    const departures: number[] = []
    const model = recordingModel(departures)
    const slept = async (paceMs: number, run: () => Promise<any>) => {
      if (paceMs > 0) await new Promise((resolve) => setTimeout(resolve, paceMs))
      return run()
    }

    await Promise.all([slept(400, () => model.doGenerate({ prompt: [] })), slept(400, () => model.doGenerate({ prompt: [] }))])

    expect(departures).toHaveLength(2)
    expect(Math.abs(departures[1]! - departures[0]!)).toBeLessThan(300)
  }, 30_000)
})
