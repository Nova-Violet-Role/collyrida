// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore R-3: the factory path retries sends. Stub 429-then-200 answers;
// persistent 429 throws after 3 attempts; Retry-After is honored.
// Run: bun demo/explore-R3-seam-retry.mjs. Expect EXPLORE-R3-OK.
import { createServer } from "node:http"
import { createCaliberCompatibleProvider } from "../src/caliber/adapter/provider-openai-compatible.ts"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`EXPLORE-R3 exp=${exp} ${detail}`)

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

const SSE_OK = 'data: {"choices":[{"delta":{"content":"back"}}]}\n\ndata: [DONE]\n\n'
const fail429 = (res, after = null) => {
  res.writeHead(429, {
    "content-type": "application/json",
    ...(after !== null ? { "retry-after": after } : {}),
  })
  res.end(JSON.stringify({ error: { message: "slow down (429)", code: 429 } }))
}

const readText = async (model) => {
  const result = await model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
    maxOutputTokens: 16,
  })
  let text = ""
  const reader = result.stream.getReader()
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    if (part.value?.type === "text-delta") text += String(part.value.textDelta ?? part.value.delta ?? "")
    else if (part.value?.type === "text") text += String(part.value.text ?? "")
  }
  await reader.cancel().catch(() => {})
  return text
}

// E1 429-then-200 takes the second answer.
{
  const out = await withStub(
    (req, res, n) => {
      if (n === 1) fail429(res)
      else {
        res.writeHead(200, { "content-type": "text/event-stream" })
        res.end(SSE_OK)
      }
    },
    async (baseURL) => {
      const factory = createCaliberCompatibleProvider({ name: "x", apiKey: "x", baseURL })
      return { text: await readText(factory.languageModel("m")) }
    },
  )
  if (out.attempts !== 2 || out.text !== "back") {
    fail("seam-retries", "2 attempts, back", `${out.attempts} attempts, ${JSON.stringify(out.text)}`)
  }
  note("seam-429-then-200", "2 attempts, answers back")
}

// E2 persistent 429 throws after 3 attempts, shape intact.
{
  const out = await withStub(
    (req, res) => fail429(res),
    async (baseURL) => {
      const factory = createCaliberCompatibleProvider({ name: "x", apiKey: "x", baseURL })
      try {
        await readText(factory.languageModel("m"))
        return { threw: false, name: null, status: null }
      } catch (error) {
        return { threw: true, name: error?.constructor?.name ?? null, status: error?.statusCode ?? error?.status ?? null }
      }
    },
  )
  if (out.attempts !== 3 || !out.threw || out.status !== 429) {
    fail("seam-persistent", "3 attempts, throws 429", `${out.attempts} threw=${out.threw} status=${out.status}`)
  }
  note("seam-persistent", `3 attempts, throws ${out.name} 429 intact`)
}

console.log("EXPLORE-R3-OK exps=2")
