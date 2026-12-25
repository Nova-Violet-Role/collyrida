// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createServer, type IncomingMessage, type Server } from "node:http"
import { Effect } from "effect"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible"
import { caliberService, resetCaliberService } from "../src/caliber/adapter/provider"
import { MODEL_SCOPE } from "../src/caliber/adapter/caliber-adapter"

// One turn, one bill.
//
// Measured before this file existed: a turn the provider billed 604 tokens was
// charged 628 — the model scope's 604 (the bill, settled) PLUS the endpoint
// scope's 24 (the request estimate, which is a duplicate of the prompt half).
// A rate limit is spent once; two scopes each holding a share of it spend it
// twice, and the pipe is paced against a number the provider never charged.
//
// The model scope owns the bill, because the bill is where the bill is: the
// provider's own count arrives with the model result. The endpoint scope keeps
// its window, its flow shares and its RTT — that is what makes two endpoints
// two independent scopes — but it does not hold a second copy of the turn's
// tokens.
//
// So the claim here is about the TOTAL across every scope: one governed turn
// charges exactly what the provider billed, once.

const BILLED = { prompt_tokens: 28, completion_tokens: 576, total_tokens: 604 }

const jsonServer = async (): Promise<{ server: Server; url: string }> => {
  const server = createServer((req: IncomingMessage, res) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk: Buffer) => chunks.push(chunk))
    req.on("end", () => {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(
        JSON.stringify({
          id: "chatcmpl-single-bill",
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

/** Every scope's charge, and the total across them. */
const ledger = async () => {
  const service = caliberService()
  const scopes = await Effect.runPromise(service.scopes())
  const perScope: Record<string, number> = {}
  for (const scope of scopes) {
    const stats = await Effect.runPromise(service.stats(scope))
    perScope[scope] = stats?.chargedTokens ?? 0
  }
  const total = Object.values(perScope).reduce((sum, charged) => sum + charged, 0)
  return { perScope, total }
}

describe("one governed turn, one bill", () => {
  test("the total charged across every scope is what the provider billed", async () => {
    const { server, url } = await jsonServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "single-bill",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      const { total } = await ledger()
      expect(total).toBe(BILLED.total_tokens)
    } finally {
      server.close()
    }
  }, 30_000)

  test("the model scope alone holds the bill", async () => {
    const { server, url } = await jsonServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "single-bill-model",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      const { perScope } = await ledger()
      expect(perScope[MODEL_SCOPE]).toBe(BILLED.total_tokens)
    } finally {
      server.close()
    }
  }, 30_000)

  test("the endpoint scope does not hold a second copy of the prompt half", async () => {
    // The endpoint scope keeps its own window and its own RTT — that is what
    // makes two endpoints two independent scopes. What it must not do is hold a
    // count of the same tokens the model scope already holds.
    const { server, url } = await jsonServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "single-bill-endpoint",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      const { perScope } = await ledger()
      const endpoint = Object.entries(perScope).find(([scope]) => scope !== MODEL_SCOPE)
      expect(endpoint).toBeDefined()
      expect(endpoint?.[1]).toBe(0)
    } finally {
      server.close()
    }
  }, 30_000)

  test("two turns are charged two bills, not one and a half", async () => {
    const { server, url } = await jsonServer()
    try {
      const provider = createCaliberCompatibleProvider({
        name: "two-bills",
        baseURL: url,
        apiKey: "test-key",
        tin: "bulk",
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      })
      await provider.languageModel("probe-model").doGenerate({
        prompt: [{ role: "user", content: [{ type: "text", text: "hello again" }] }],
      })
      const { total } = await ledger()
      expect(total).toBe(BILLED.total_tokens * 2)
    } finally {
      server.close()
    }
  }, 30_000)
})
