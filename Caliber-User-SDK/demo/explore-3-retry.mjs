// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore X-3: does anything ever retry? The factory path against flaky
// stubs, our own RetryLLMAdapter driven directly, and a wiring audit.
// Run: bun demo/explore-3-retry.mjs. Expect EXPLORE-3-OK.
import { createServer } from "node:http"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible.ts"
import { RetryLLMAdapter } from "../src/caliber/llm/retry-adapter.ts"
import { LLMRequestError, parseRetryAfterMs } from "../src/caliber/errors.ts"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-3 exp=${exp} ${detail}`)

const withStub = async (handler, fn) => {
  let attempts = 0
  const server = createServer((req, res) => {
    attempts++
    handler(req, res, attempts)
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  try {
    return { ...(await fn(`http://127.0.0.1:${server.address().port}/v1`)), attempts }
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
}

const drain = async (model) => {
  const result = await model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
    maxOutputTokens: 16,
  })
  const reader = result.stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
  }
  await reader.cancel().catch(() => {})
}

// E1 factory path, 429-then-200: takes the second answer (R-3: the seam
// retries sends; before R-3 this pinned 1 attempt + throw).
{
  const sse = 'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n'
  const out = await withStub(
    (req, res, n) => {
      if (n === 1) {
        res.writeHead(429, { "content-type": "application/json" })
        res.end(JSON.stringify({ error: { message: "slow down (429)", code: 429 } }))
      } else {
        res.writeHead(200, { "content-type": "text/event-stream" })
        res.end(sse)
      }
    },
    async (baseURL) => {
      const factory = createCaliberCompatibleProvider({ name: "x", apiKey: "x", baseURL })
      try {
        await drain(factory.languageModel("m"))
        return { threw: false, status: null }
      } catch (error) {
        return { threw: true, status: error?.statusCode ?? error?.status ?? null }
      }
    },
  )
  if (out.attempts !== 2 || out.threw) {
    fail("factory-retries", "2 attempts, answers", `${out.attempts} attempts threw=${out.threw} status=${out.status}`)
  }
  note("factory-429-then-200", "2 attempts, answers — the seam retries sends")
}

// E2 factory path, 500 always: shape of the error, attempts bounded.
{
  const out = await withStub(
    (req, res) => {
      res.writeHead(500, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "broken (500)", code: 500 } }))
    },
    async (baseURL) => {
      const factory = createCaliberCompatibleProvider({ name: "x", apiKey: "x", baseURL })
      try {
        await drain(factory.languageModel("m"))
        return { threw: false, name: null, status: null, message: null }
      } catch (error) {
        return { threw: true, name: error?.constructor?.name ?? null, status: error?.statusCode ?? error?.status ?? null, message: String(error?.message ?? "").slice(0, 60) }
      }
    },
  )
  if (out.attempts !== 3 || !out.threw) fail("factory-500", "3 attempts, throws", `${out.attempts} threw=${out.threw}`)
  note("factory-500", `3 attempts, throws ${out.name} status=${out.status} msg=${JSON.stringify(out.message)}`)
}

// E3 our RetryLLMAdapter, flaky inner: fails twice with 429, then answers.
{
  let calls = 0
  const delays = []
  const inner = {
    stream: async () => {
      calls++
      if (calls <= 2) throw new LLMRequestError(429, "slow down (429)")
      return { text: "ok" }
    },
  }
  const retrying = new RetryLLMAdapter(inner, {
    maxRetries: 3,
    baseDelay: 1,
    maxDelay: 10,
    onRetry: (attempt, error, delay) => delays.push(delay),
  })
  const out = await retrying.stream({})
  if (calls !== 3 || out?.text !== "ok") fail("retry-fires", "3 calls, ok", `${calls} calls`)
  if (delays.length !== 2 || !delays.every((d) => d > 0 && d <= 10)) {
    fail("retry-backoff", "2 delays in (0,10]", delays.join(","))
  }
  note("retry-adapter", `3 calls, ok, backoff=${delays.map((d) => d.toFixed(2)).join("/")}ms`)
}

// E4 retry-after honored above the computed backoff.
{
  const delays = []
  let calls = 0
  const inner = {
    stream: async () => {
      calls++
      if (calls === 1) throw new LLMRequestError(429, "slow (429)", 50)
      return { text: "ok" }
    },
  }
  const retrying = new RetryLLMAdapter(inner, {
    maxRetries: 3,
    baseDelay: 1,
    maxDelay: 1000,
    onRetry: (attempt, error, delay) => delays.push(delay),
  })
  await retrying.stream({})
  if (delays.length !== 1 || delays[0] < 50) fail("retry-after", "delay >= 50", delays.join(","))
  note("retry-after", `hint 50ms honored with delay=${delays[0].toFixed(2)}ms`)
}

// E5 non-retryable: a 400 throws on the first attempt.
{
  let calls = 0
  const inner = {
    stream: async () => {
      calls++
      throw new LLMRequestError(400, "bad (400)")
    },
  }
  const retrying = new RetryLLMAdapter(inner, { maxRetries: 3, baseDelay: 1 })
  let threw = false
  try {
    await retrying.stream({})
  } catch {
    threw = true
  }
  if (!threw || calls !== 1) fail("retry-400", "throws after 1", `threw=${threw} calls=${calls}`)
  note("retry-400", "throws after 1 call — no retry")
}

// E6 Retry-After parsing: seconds, HTTP-date, garbage.
{
  const seconds = parseRetryAfterMs("120")
  const httpDate = parseRetryAfterMs(new Date(Date.now() + 5000).toUTCString())
  const garbage = parseRetryAfterMs("eventually")
  const missing = parseRetryAfterMs(null)
  if (seconds !== 120000) fail("retry-after-seconds", 120000, seconds)
  note("retry-after-parse", `120s=${seconds}ms httpDate~5s=${httpDate}ms garbage=${garbage} missing=${missing}`)
}

console.log("EXPLORE-3-OK exps=6")
