// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createServer, type IncomingMessage, type Server } from "node:http"
import { Effect } from "effect"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible"
import { caliberService, resetCaliberService } from "../src/caliber/adapter/provider"
import { MODEL_SCOPE } from "../src/caliber/adapter/caliber-adapter"

// What the governor is charged must be what the provider BILLS.
//
// Measured before this file existed: a turn the provider billed 604 tokens
// was charged 45 — the request estimate at the model seam (21) plus the body
// estimate at the fetch seam (24). The governor was pacing a pipe it believed
// was nearly empty, thirteen times under the truth.
//
// The provider's own count is the truth. The SDK hands it over: on the result
// for a non-streaming call, and on the final stream part for a streaming one.
// The adapter asks for it (`includeUsage`), because a provider that was never
// asked reports nothing.
//
// The scope read here is the model seam's, because that is where the bill
// arrives. The fetch seam keeps its own transport-level estimate on the
// endpoint scope; that is a second, smaller bucket, and it says nothing about
// what this file claims.

const BILLED = { prompt_tokens: 28, completion_tokens: 576, total_tokens: 604 }

const jsonServer = async (): Promise<{ server: Server; url: string }> => {
  const server = createServer((req: IncomingMessage, res) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk: Buffer) => chunks.push(chunk))
    req.on("end", () => {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(
        JSON.stringify({
          id: "chatcmpl-billing",
          object: "chat.completion",
          created: 0,
          model: "probe-model",
          choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
          usage: BILLED,
        }),
      )
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (typeof address !== "object" || address === null) throw new Error("the test server did not bind")
  return { server, url: `http://127.0.0.1:${address.port}/v1` }
}

const sseServer = async (): Promise<{ server: Server; url: string }> => {
  const events = [
    `data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta: { role: "assistant" } }] })}\n\n`,
    `data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta: { content: "ok" } }] })}\n\n`,
    `data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: BILLED })}\n\n`,
    "data: [DONE]\n\n",
  ]
  const server = createServer((req: IncomingMessage, res) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk: Buffer) => chunks.push(chunk))
    req.on("end", () => {
      res.writeHead(200, { "content-type": "text/event-stream" })
      for (const event of events) res.write(event)
      res.end()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (typeof address !== "object" || address === null) throw new Error("the test server did not bind")
  return { server, url: `http://127.0.0.1:${address.port}/v1` }
}

// Only these keys are touched and only these are restored.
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
  process.env.OPENCODE_CALIBER_SUSTAINABLE_TPM = "60000"
  process.env.OPENCODE_CALIBER_BURST = "20000"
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

const charged = async () => {
  const stats = await Effect.runPromise(caliberService().stats(MODEL_SCOPE))
  return stats?.chargedTokens ?? 0
}

describe("the billing of a governed turn", () => {
  test("a non-streaming turn is charged what the provider billed", async () => {
    const { server, url } = await jsonServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "billing-json",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      expect(await charged()).toBe(BILLED.total_tokens)
    } finally {
      server.close()
    }
  }, 30_000)

  test("a streaming turn is charged what the provider billed", async () => {
    const { server, url } = await sseServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "billing-sse",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      const result = await provider.languageModel("probe-model").doStream({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      for await (const _ of result.stream) {
        // Drain the stream: the count arrives with its last part.
      }
      expect(await charged()).toBe(BILLED.total_tokens)
    } finally {
      server.close()
    }
  }, 30_000)

  test("the control: the bill is the provider's, not the request's size", async () => {
    // The request estimate for this prompt is far below the bill: a turn that
    // answered at length costs the provider hundreds of tokens and the request
    // a handful. Charging the estimate is what made the governor blind.
    const { server, url } = await jsonServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "billing-control",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      const total = await charged()
      expect(total).toBeGreaterThan(BILLED.prompt_tokens * 2)
    } finally {
      server.close()
    }
  }, 30_000)
})
