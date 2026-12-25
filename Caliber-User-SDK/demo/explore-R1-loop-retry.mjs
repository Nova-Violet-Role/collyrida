// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore R-1: which retry adapter runs inside the governed loop? The inner
// fails once with a 3000 ms retry-after hint, then answers. Ours honors the
// hint (wall >= 2900 ms); agent-core's ignores it (~1000 ms base delay).
// Run: bun demo/explore-R1-loop-retry.mjs. Expect EXPLORE-R1-OK.
import { MockLLMAdapter } from "@awesome-agent/agent-core"
import { Governor } from "../src/caliber/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.js"
import { LLMRequestError } from "../src/caliber/errors.js"
import { createGovernedLoop } from "../src/caliber/adapter/governed-loop.js"

const fail = (exp, expected, actual) => {
  console.error(`EXPLORE-RED exp=${exp} expected=${expected} actual=${actual}`)
  process.exit(1)
}

const governor = new Governor(DEFAULT_CALIBER_CONFIG)
const caliber = {
  paceDelayMs: (scope, tin, cost, flow) => Promise.resolve(governor.paceDelayMs(scope, tin, cost, flow)),
  observe: (scope, rttMs) => Promise.resolve(governor.observe(scope, rttMs)),
  onLoss: (scope, kind) => Promise.resolve(governor.onLoss(scope, kind)),
  settle: (scope, flow, billed) => Promise.resolve(governor.settle(scope, flow, billed)),
  forgive: (scope, flow, cost) => Promise.resolve(governor.forgive(scope, flow, cost)),
}

const mock = new MockLLMAdapter().addResponse({ text: "recovered", usage: { inputTokens: 10, outputTokens: 20 } })
let calls = 0
const flaky = {
  stream: async (request) => {
    calls++
    if (calls === 1) throw new LLMRequestError(429, "slow down (429)", 3000)
    return mock.stream(request)
  },
}

const loop = createGovernedLoop({
  inner: flaky,
  caliber,
  scope: "r1",
  flow: "r1-1",
  agent: { id: "r1", name: "R1", prompt: "Answer." },
})

const start = Date.now()
const result = await loop.run("hi", "r1-session")
const wall = Date.now() - start

console.log(`EXPLORE-R1 output=${result.output} calls=${calls} wall=${wall}ms`)
if (result.output !== "recovered" || calls !== 2) {
  fail("loop-retries", "recovered after 2 calls", `${result.output} after ${calls}`)
}
if (wall < 2900) {
  fail("loop-honors-hint", "wall >= 2900ms (our adapter)", `${wall}ms (external adapter?)`)
}
console.log("EXPLORE-R1-OK loop retries with the hint honored")
