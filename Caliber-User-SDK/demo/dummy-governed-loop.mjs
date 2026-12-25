// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Dummy: the governed loop through the SHIPPED artifact, not src.
//
// Loads createGovernedLoop and Governor from dist-collyrida (what a
// consumer imports), answers through MockLLMAdapter (no network), and
// proves one turn ends charged exactly the provider bill. Run:
//   bun demo/dummy-governed-loop.mjs
// Expect: DUMMY-GOVERNED-LOOP-OK

import { MockLLMAdapter } from "@awesome-agent/agent-core"
import { Governor } from "../dist-collyrida/governor.js"
import { DEFAULT_CALIBER_CONFIG } from "../dist-collyrida/types.js"
import { createGovernedLoop } from "../dist-collyrida/adapter/governed-loop.js"

const governor = new Governor(DEFAULT_CALIBER_CONFIG)
const caliber = {
  paceDelayMs: (scope, tin, cost, flow) => Promise.resolve(governor.paceDelayMs(scope, tin, cost, flow)),
  observe: (scope, rttMs) => Promise.resolve(governor.observe(scope, rttMs)),
  onLoss: (scope, kind) => Promise.resolve(governor.onLoss(scope, kind)),
  settle: (scope, flow, billed) => Promise.resolve(governor.settle(scope, flow, billed)),
}

const inner = new MockLLMAdapter().addResponse({
  text: "hello",
  usage: { inputTokens: 28, outputTokens: 576 },
})

const loop = createGovernedLoop({
  inner,
  caliber,
  scope: "dummy",
  flow: "dummy-1",
  agent: { id: "dummy", name: "Dummy", prompt: "Answer." },
})

const result = await loop.run("hi", "dummy-session")
const charged = governor.stats("dummy")?.chargedTokens

if (result.output !== "hello" || charged !== 604) {
  console.error(`DUMMY-GOVERNED-LOOP-FAIL output=${result.output} charged=${charged}`)
  process.exit(1)
}
console.log("DUMMY-GOVERNED-LOOP-OK output=hello charged=604")
