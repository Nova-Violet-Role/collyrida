// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Explore R-2: close the loop — run a real governed loop, capture every event
// it emits, fold them through chatReducer, and assert the final ChatState.
// Run: bun demo/explore-R2-loop-reducer.mjs. Expect EXPLORE-R2-OK.
import { MockLLMAdapter } from "@awesome-agent/agent-core"
import { Governor } from "../src/caliber/governor.ts"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"
import { createGovernedLoop } from "../src/caliber/adapter/governed-loop.ts"
import { chatReducer, INITIAL_CHAT_STATE } from "../src/caliber/ui/reducer.ts"
import { generateId } from "../src/caliber/ui/generate-id.ts"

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

const mock = new MockLLMAdapter().addResponse({
  text: "hello reducer",
  usage: { inputTokens: 10, outputTokens: 20 },
})
const events = []
const loop = createGovernedLoop({
  inner: mock,
  caliber,
  scope: "r2",
  flow: "r2-1",
  agent: { id: "r2", name: "R2", prompt: "Answer." },
  onEvent: (event) => events.push(event),
})

const result = await loop.run("hi", "r2-session")
if (events.length === 0) fail("loop-emits", "events emitted", "none — nothing to fold")

let state = chatReducer(INITIAL_CHAT_STATE, {
  type: "send",
  userMessage: { id: generateId(), role: "user", parts: [{ type: "text", text: "hi" }], createdAt: Date.now() },
})
for (const event of events) {
  state = chatReducer(state, { type: "event", event, resolvers: [] })
}

const kinds = [...new Set(events.map((e) => e.type))].join(",")
console.log(`EXPLORE-R2 events=${events.length} kinds=[${kinds}] output=${result.output}`)
console.log(
  `EXPLORE-R2 state messages=${state.messages.length} status=${state.status} phase=${state.phase} usage=${state.usage.input}/${state.usage.output}`,
)

const assistant = state.messages.find((m) => m.role === "assistant")
const text = (assistant?.parts ?? []).filter((p) => p.type === "text").map((p) => p.text).join("")
if (!text.includes("hello reducer")) fail("reducer-text", "hello reducer folded", JSON.stringify(text).slice(0, 60))
if (state.usage.input < 10 || state.usage.output < 20) {
  fail("reducer-usage", "usage >= 10/20", `${state.usage.input}/${state.usage.output}`)
}
if (state.status !== "idle" || state.phase !== "done") {
  fail("reducer-final", "idle/done", `${state.status}/${state.phase}`)
}
console.log("EXPLORE-R2-OK real loop events fold into ChatState")
