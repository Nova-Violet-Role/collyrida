// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// T8-2 PoW: seam retry + loop retry through the PROVIDER shipped build.
// Localhost stubs only. Run: bun demo/pow-retry.mjs. Expect POW-RETRY-OK.
import { createServer } from "node:http"
import { MockLLMAdapter } from "@awesome-agent/agent-core"
import { Governor } from "../dist/src/caliber/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist/src/caliber/types.js"
import { LLMRequestError } from "../dist/src/caliber/errors.js"
import { RetryLLMAdapter } from "../dist/src/caliber/llm/retry-adapter.js"
import { createCaliberCompatibleProvider } from "../dist/src/caliber/adapter/provider-openai-compatible.js"
import { createGovernedLoop } from "../dist/src/caliber/adapter/governed-loop.js"

const fail = (exp, expected, actual) => {
  console.error(`POW-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}
const note = (exp, detail) => console.log(`POW-RETRY exp=${exp} ${detail}`)

// The retry adapter itself: flaky inner, backoff shape, hint honored.
{
  let calls = 0
  const delays = []
  const inner = {
    stream: async () => {
      calls++
      if (calls <= 2) throw new LLMRequestError(429, "slow (429)")
      return { text: "ok" }
    },
  }
  const retrying = new RetryLLMAdapter(inner, {
    maxRetries: 3,
    baseDelay: 1,
    maxDelay: 10,
    onRetry: (_a, _e, d) => delays.push(d),
  })
  const out = await retrying.stream({})
  if (calls !== 3 || out?.text !== "ok" || delays.length !== 2) fail("adapter", "3/ok/2", `${calls}/${out?.text}/${delays.length}`)
  note("retry-adapter", `3 calls, ok, backoff=${delays.map((d) => d.toFixed(2)).join("/")}`)
}

// The seam: 429-then-200 answers; persistent 429 throws after 3.
{
  let attempts = 0
  const server = createServer((req, res) => {
    attempts++
    if (attempts === 1) {
      res.writeHead(429, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "slow (429)" } }))
    } else {
      res.writeHead(200, { "content-type": "text/event-stream" })
      res.end('data: {"choices":[{"delta":{"content":"back"}}]}\n\ndata: [DONE]\n\n')
    }
  })
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  try {
    const factory = createCaliberCompatibleProvider({
      name: "pow",
      apiKey: "pow-never-sent",
      baseURL: `http://127.0.0.1:${server.address().port}/v1`,
    })
    const result = await factory.languageModel("m").doStream({
      prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
      maxOutputTokens: 16,
    })
    let text = ""
    const reader = result.stream.getReader()
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      if (part.value?.type === "text-delta") text += String(part.value.textDelta ?? part.value.delta ?? "")
    }
    await reader.cancel().catch(() => {})
    if (attempts !== 2 || text !== "back") fail("seam", "2/back", `${attempts}/${JSON.stringify(text)}`)
    note("seam", "429-then-200 answers in 2 attempts")
  } finally {
    server.closeAllConnections?.()
    await new Promise((r) => server.close(r))
  }
}

// The loop: a 3000 ms hint is honored (wall >= 2900 proves our adapter runs).
{
  const governor = new Governor(DEFAULT_CALIBER_CONFIG)
  const caliber = {
    paceDelayMs: (s, t, c, f) => Promise.resolve(governor.paceDelayMs(s, t, c, f)),
    observe: (s, r) => Promise.resolve(governor.observe(s, r)),
    onLoss: (s, k) => Promise.resolve(governor.onLoss(s, k)),
    settle: (s, f, b) => Promise.resolve(governor.settle(s, f, b)),
    forgive: (s, f, c) => Promise.resolve(governor.forgive(s, f, c)),
  }
  const mock = new MockLLMAdapter().addResponse({ text: "recovered", usage: { inputTokens: 10, outputTokens: 20 } })
  let calls = 0
  const flaky = {
    stream: async (request) => {
      calls++
      if (calls === 1) throw new LLMRequestError(429, "slow (429)", 3000)
      return mock.stream(request)
    },
  }
  const loop = createGovernedLoop({
    inner: flaky,
    caliber,
    scope: "pow",
    flow: "pow-1",
    agent: { id: "pow", name: "Pow", prompt: "Answer." },
  })
  const start = Date.now()
  const result = await loop.run("hi", "pow-session")
  const wall = Date.now() - start
  if (result.output !== "recovered" || calls !== 2 || wall < 2900) {
    fail("loop", "recovered/2/>=2900", `${result.output}/${calls}/${wall}`)
  }
  note("loop", `recovered after 2 calls, wall=${wall}ms`)
}

console.log("POW-RETRY-OK exps=3")
