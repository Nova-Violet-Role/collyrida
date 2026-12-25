// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import type { Message } from "../src/caliber/llm/types"
import {
  AdaptiveEstimator,
  CharBasedEstimator,
  DEFAULT_CHARS_PER_TOKEN,
} from "../src/caliber/context/estimator"
import { DefaultContextBuilder } from "../src/caliber/context/builder"
import { DefaultPruner } from "../src/caliber/context/pruner"
import { LLMCompactor } from "../src/caliber/context/compactor"
import { StreamingCompactor } from "../src/caliber/context/streaming-compactor"
import { buildTranscript } from "../src/caliber/context/transcript"
import { MockLLMAdapter } from "./helpers/mock-adapter"

const userMsg = (text: string): Message => ({ role: "user", content: text })

const systemMsg = (text: string): Message => ({ role: "system", content: text })

const assistantMsg = (text: string): Message => ({
  role: "assistant",
  content: [{ type: "text", text }],
})

describe("CharBasedEstimator", () => {
  test("estimates tokens as chars per token by default", () => {
    const estimator = new CharBasedEstimator()
    const messages = [userMsg("x".repeat(100))]
    expect(estimator.estimate(messages)).toBe(100 / DEFAULT_CHARS_PER_TOKEN)
  })

  test("accepts custom charsPerToken", () => {
    const estimator = new CharBasedEstimator(2)
    const messages = [userMsg("x".repeat(100))]
    expect(estimator.estimate(messages)).toBe(50)
  })

  test("counts assistant text and tool_call args", () => {
    const estimator = new CharBasedEstimator(4)
    const messages: Message[] = [
      {
        role: "assistant",
        content: [
          { type: "text", text: "hello" },
          { type: "tool_call", id: "tc1", name: "read", args: { p: 1 } },
        ],
      },
    ]
    // RR-04: envelope chars count too — text 5 + id 3 + name 4 + args 7 = 19-chars
    expect(estimator.estimate(messages)).toBe(5)
  })

  test("tool result counts its toolCallId", () => {
    const estimator = new CharBasedEstimator(4)
    const messages: Message[] = [
      { role: "tool", toolCallId: "tc1", content: "result" },
    ]
    expect(estimator.estimate(messages)).toBe(3)
  })

  test("small tool call args are not free: {p:1} with id and name", () => {
    const estimator = new CharBasedEstimator(4)
    const messages: Message[] = [
      {
        role: "assistant",
        content: [{ type: "tool_call", id: "1", name: "f", args: { p: 1 } }],
      },
    ]
    expect(estimator.estimate(messages)).toBe(3)
  })

  test("handles empty messages", () => {
    const estimator = new CharBasedEstimator()
    expect(estimator.estimate([])).toBe(0)
  })

  test("counts user array text parts by their length", () => {
    const estimator = new CharBasedEstimator(4)
    const messages: Message[] = [
      { role: "user", content: [{ type: "text", text: "x".repeat(100) }] },
    ]
    expect(estimator.estimate(messages)).toBe(25)
  })

  test("counts image parts as zero chars", () => {
    const estimator = new CharBasedEstimator(4)
    const messages: Message[] = [
      {
        role: "user",
        content: [{ type: "image_url", image_url: { url: "https://x/y.png" } }],
      },
    ]
    expect(estimator.estimate(messages)).toBe(0)
  })

  test("adds imageTokens to the estimate", () => {
    const estimator = new CharBasedEstimator(4)
    const messages = [userMsg("x".repeat(100))]
    expect(estimator.estimate(messages, { imageTokens: 50 })).toBe(75)
  })

  test("adds systemChars to the char pool", () => {
    const estimator = new CharBasedEstimator(4)
    const messages = [userMsg("x".repeat(100))]
    expect(estimator.estimate(messages, { systemChars: 100 })).toBe(50)
  })
})

describe("AdaptiveEstimator", () => {
  test("starts with default ratio", () => {
    const adaptive = new AdaptiveEstimator()
    const charBased = new CharBasedEstimator()
    const messages = [userMsg("x".repeat(200))]
    expect(adaptive.estimate(messages)).toBe(charBased.estimate(messages))
  })

  test("adjusts ratio after calibration", () => {
    const estimator = new AdaptiveEstimator({ alpha: 0.5 })
    const messages = [userMsg("x".repeat(400))]
    const beforeEstimate = estimator.estimate(messages)
    estimator.calibrate(200, messages)
    const afterEstimate = estimator.estimate(messages)
    expect(afterEstimate).toBeGreaterThan(beforeEstimate)
    expect(estimator.currentRatio).toBeCloseTo(3.0, 1)
  })

  test("converges toward real ratio over multiple calibrations", () => {
    const estimator = new AdaptiveEstimator({ alpha: 0.3 })
    const messages = [userMsg("x".repeat(300))]
    for (let i = 0; i < 20; i++) {
      estimator.calibrate(100, messages)
    }
    expect(estimator.currentRatio).toBeCloseTo(3.0, 0)
  })

  test("skips calibration when actual tokens is zero", () => {
    const estimator = new AdaptiveEstimator()
    const ratioBefore = estimator.currentRatio
    estimator.calibrate(0, [userMsg("hello")])
    expect(estimator.currentRatio).toBe(ratioBefore)
  })

  test("skips calibration when messages are empty", () => {
    const estimator = new AdaptiveEstimator()
    const ratioBefore = estimator.currentRatio
    estimator.calibrate(100, [])
    expect(estimator.currentRatio).toBe(ratioBefore)
  })

  test("accepts custom initial ratio and alpha", () => {
    const estimator = new AdaptiveEstimator({
      initialCharsPerToken: 3,
      alpha: 0.1,
    })
    expect(estimator.currentRatio).toBe(3)
    const messages = [userMsg("x".repeat(300))]
    estimator.calibrate(100, messages)
    expect(estimator.currentRatio).toBeCloseTo(3.0, 1)
  })

  test("calibrate counts systemChars in the numerator", () => {
    const estimator = new AdaptiveEstimator({ alpha: 0.5 })
    const messages = [userMsg("x".repeat(400))]
    estimator.calibrate(200, messages, { systemChars: 200 })
    expect(estimator.currentRatio).toBeCloseTo(3.5, 1)
  })

  test("calibrate removes imageTokens from the denominator", () => {
    const estimator = new AdaptiveEstimator({ alpha: 0.5 })
    const messages = [userMsg("x".repeat(400))]
    estimator.calibrate(200, messages, { imageTokens: 100 })
    expect(estimator.currentRatio).toBeCloseTo(4.0, 1)
  })

  test("calibrate skips when text tokens are zero", () => {
    const estimator = new AdaptiveEstimator()
    const ratioBefore = estimator.currentRatio
    estimator.calibrate(100, [userMsg("hello")], { imageTokens: 100 })
    expect(estimator.currentRatio).toBe(ratioBefore)
  })
})

describe("DefaultContextBuilder", () => {
  const builder = new DefaultContextBuilder()

  test("builds from base prompt only", () => {
    const result = builder.build({ basePrompt: "You are helpful." })
    expect(result).toBe("You are helpful.")
  })

  test("combines base plus agent prompt", () => {
    const result = builder.build({
      basePrompt: "Base.",
      agentPrompt: "Agent.",
    })
    expect(result).toBe("Base.\n\nAgent.")
  })

  test("skips empty base prompt", () => {
    const result = builder.build({
      basePrompt: "",
      agentPrompt: "Agent only.",
    })
    expect(result).toBe("Agent only.")
  })

  test("includes skill prompts wrapped in tags", () => {
    const result = builder.build({
      basePrompt: "Base.",
      skillPrompts: [
        { skillName: "revit", content: "Revit instructions" },
      ],
    })
    expect(result).toContain('<skill name="revit">')
    expect(result).toContain("Revit instructions")
    expect(result).toContain("</skill>")
  })

  test("sorts skill prompts by priority with lower first", () => {
    const result = builder.build({
      basePrompt: "",
      skillPrompts: [
        { skillName: "low", content: "Low priority", priority: 200 },
        { skillName: "high", content: "High priority", priority: 10 },
      ],
    })

    const highIdx = result.indexOf("High priority")
    const lowIdx = result.indexOf("Low priority")
    expect(highIdx).toBeLessThan(lowIdx)
  })

  test("skills without priority get default 100", () => {
    const result = builder.build({
      basePrompt: "",
      skillPrompts: [
        { skillName: "after", content: "After", priority: 200 },
        { skillName: "default", content: "Default" },
      ],
    })

    const defaultIdx = result.indexOf("Default")
    const afterIdx = result.indexOf("After")
    expect(defaultIdx).toBeLessThan(afterIdx)
  })

  test("includes dynamic sections wrapped in custom tags", () => {
    const result = builder.build({
      basePrompt: "Base.",
      dynamicSections: [
        { key: "env", label: "environment", content: "Windows 11" },
      ],
    })
    expect(result).toContain("<environment>")
    expect(result).toContain("Windows 11")
    expect(result).toContain("</environment>")
  })

  test("full prompt assembly order is base, agent, skills, dynamic", () => {
    const result = builder.build({
      basePrompt: "BASE",
      agentPrompt: "AGENT",
      skillPrompts: [{ skillName: "s1", content: "SKILL" }],
      dynamicSections: [{ key: "d1", label: "dyn", content: "DYNAMIC" }],
    })

    const baseIdx = result.indexOf("BASE")
    const agentIdx = result.indexOf("AGENT")
    const skillIdx = result.indexOf("SKILL")
    const dynIdx = result.indexOf("DYNAMIC")

    expect(baseIdx).toBeLessThan(agentIdx)
    expect(agentIdx).toBeLessThan(skillIdx)
    expect(skillIdx).toBeLessThan(dynIdx)
  })

  test("sorts memory sections by relevance with highest first", () => {
    const result = builder.build({
      basePrompt: "",
      memorySections: [
        { key: "low", content: "LOW", relevance: 0.2 },
        { key: "high", content: "HIGH", relevance: 0.9 },
      ],
    })

    const highIdx = result.indexOf("HIGH")
    const lowIdx = result.indexOf("LOW")
    expect(highIdx).toBeLessThan(lowIdx)
  })

  test("keeps original order for equal skill priorities", () => {
    const result = builder.build({
      basePrompt: "",
      skillPrompts: [
        { skillName: "first", content: "FIRST" },
        { skillName: "second", content: "SECOND" },
      ],
    })

    const firstIdx = result.indexOf("FIRST")
    const secondIdx = result.indexOf("SECOND")
    expect(firstIdx).toBeLessThan(secondIdx)
  })
})

describe("DefaultPruner", () => {
  const pruner = new DefaultPruner()

  test("shouldPrune returns false when under token limit", () => {
    const messages: Message[] = [userMsg("hi")]
    expect(pruner.shouldPrune(messages, 100_000)).toBe(false)
  })

  test("shouldPrune returns true when over token limit", () => {
    const longMsg = "x".repeat(400)
    const messages: Message[] = [userMsg(longMsg)]
    expect(pruner.shouldPrune(messages, 50)).toBe(true)
  })

  test("prune preserves last N messages", () => {
    const pad = "x".repeat(200)
    const messages: Message[] = [
      userMsg("old1" + pad),
      assistantMsg("old2" + pad),
      userMsg("old3" + pad),
      assistantMsg("old4" + pad),
      userMsg("recent1" + pad),
      assistantMsg("recent2" + pad),
    ]

    const result = pruner.prune(messages, {
      maxTokens: 110,
      preserveSystemPrompt: false,
      preserveLastN: 2,
    })

    expect(result).toHaveLength(2)
    expect(result[0]).toBe(messages[4])
    expect(result[1]).toBe(messages[5])
  })

  test("prune preserves system messages when configured", () => {
    const messages: Message[] = [
      systemMsg("system prompt"),
      userMsg("old message with lots of content ".repeat(50)),
      userMsg("recent"),
    ]

    const result = pruner.prune(messages, {
      maxTokens: 30,
      preserveSystemPrompt: true,
      preserveLastN: 1,
    })

    expect(result.some((m) => m.role === "system")).toBe(true)
    expect(result[result.length - 1]).toBe(messages[2])
  })

  test("prune drops oldest droppable messages first", () => {
    const pad = "x".repeat(200)
    const messages: Message[] = [
      userMsg("oldest" + pad),
      userMsg("middle" + pad),
      userMsg("newest" + pad),
    ]

    const result = pruner.prune(messages, {
      maxTokens: 55,
      preserveSystemPrompt: false,
      preserveLastN: 1,
    })

    expect(result).toHaveLength(1)
    expect((result[0] as { content: string }).content).toBe("newest" + pad)
  })

  test("prune returns all if already under limit", () => {
    const messages: Message[] = [userMsg("short"), assistantMsg("msg")]

    const result = pruner.prune(messages, {
      maxTokens: 100_000,
      preserveSystemPrompt: false,
      preserveLastN: 4,
    })

    expect(result).toHaveLength(2)
  })

  test("prune defaults preserveLastN to 4", () => {
    const messages: Message[] = Array.from({ length: 8 }, (_, i) =>
      userMsg("x".repeat(200))
    )

    const result = pruner.prune(messages, {
      maxTokens: 300,
      preserveSystemPrompt: false,
    })

    expect(result.slice(-4)).toEqual(messages.slice(-4))
  })
})

describe("LLMCompactor", () => {
  test("returns messages as-is when count <= preserveLastN", async () => {
    const llm = new MockLLMAdapter()
    const compactor = new LLMCompactor(llm, { preserveLastN: 4 })

    const messages: Message[] = [userMsg("a"), assistantMsg("b")]
    const result = await compactor.compact(messages)

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual(messages[0])
    expect(llm.requests).toHaveLength(0)
  })

  test("compacts old messages into summary plus keeps recent", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Summary of old conversation." })

    const compactor = new LLMCompactor(llm, { preserveLastN: 2 })
    const messages: Message[] = [
      userMsg("old message 1"),
      assistantMsg("old reply 1"),
      userMsg("old message 2"),
      assistantMsg("old reply 2"),
      userMsg("recent question"),
      assistantMsg("recent answer"),
    ]

    const result = await compactor.compact(messages)

    expect(result).toHaveLength(3)
    expect(result[0].role).toBe("system")
    expect((result[0] as { content: string }).content).toContain(
      "Summary of old conversation.",
    )
    expect(result[1]).toEqual(messages[4])
    expect(result[2]).toEqual(messages[5])
  })

  test("sends transcript to LLM for summarization", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "summary" })

    const compactor = new LLMCompactor(llm, { preserveLastN: 1 })
    const messages: Message[] = [
      userMsg("hello"),
      assistantMsg("hi there"),
      userMsg("latest"),
    ]

    await compactor.compact(messages)

    expect(llm.requests).toHaveLength(1)
    const req = llm.requests[0]
    expect(req.systemPrompt).toContain("summarizer")
    expect(req.messages[0].content).toContain("hello")
    expect(req.messages[0].content).toContain("hi there")
  })

  test("includes focusHint in summarization prompt", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "focused summary" })

    const compactor = new LLMCompactor(llm, { preserveLastN: 1 })
    const messages: Message[] = [
      userMsg("setup"),
      userMsg("latest"),
    ]

    await compactor.compact(messages, "wall creation")

    const prompt = llm.requests[0].messages[0].content as string
    expect(prompt).toContain("wall creation")
  })

  test("uses default preserveLastN=6 when no config", async () => {
    const llm = new MockLLMAdapter()
    const compactor = new LLMCompactor(llm)

    const messages: Message[] = Array.from({ length: 6 }, (_, i) =>
      userMsg(`msg ${i}`),
    )

    const result = await compactor.compact(messages)
    expect(result).toHaveLength(6)
    expect(llm.requests).toHaveLength(0)
  })

  test("respects custom model and maxSummaryTokens", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "s" })

    const compactor = new LLMCompactor(llm, {
      model: "gpt-4o-mini",
      maxSummaryTokens: 512,
      preserveLastN: 1,
    })

    await compactor.compact([userMsg("a"), userMsg("b")])

    expect(llm.requests[0].model).toBe("gpt-4o-mini")
    expect(llm.requests[0].maxTokens).toBe(512)
  })

  test("formats tool messages in transcript", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "s" })

    const compactor = new LLMCompactor(llm, { preserveLastN: 1 })
    const messages: Message[] = [
      { role: "tool", toolCallId: "tc1", content: "tool result" },
      userMsg("latest"),
    ]

    await compactor.compact(messages)

    const prompt = llm.requests[0].messages[0].content as string
    expect(prompt).toContain("tool: tool result")
  })
})

describe("buildTranscript", () => {
  test("renders user and system lines by role", () => {
    const text = buildTranscript([systemMsg("sys"), userMsg("hello")])
    expect(text).toBe("system: sys\nuser: hello")
  })

  test("renders assistant text parts joined", () => {
    const msg: Message = {
      role: "assistant",
      content: [
        { type: "text", text: "a" },
        { type: "text", text: "b" },
      ],
    }
    expect(buildTranscript([msg])).toBe("Assistant: ab")
  })

  test("renders tool lines", () => {
    const msg: Message = { role: "tool", toolCallId: "tc1", content: "result" }
    expect(buildTranscript([msg])).toBe("tool: result")
  })

  test("empty input renders empty", () => {
    expect(buildTranscript([])).toBe("")
  })
})

function makeContextMessages(count: number): Message[] {
  return Array.from({ length: count }, (_, i) =>
    i % 2 === 0 ? userMsg(`user-${i}`) : assistantMsg(`assistant-${i}`),
  )
}

describe("StreamingCompactor", () => {
  test("returns messages as-is when count <= preserveLastN", async () => {
    const llm = new MockLLMAdapter()
    const compactor = new StreamingCompactor(llm, { preserveLastN: 6 })

    const messages = makeContextMessages(4)
    const result = await compactor.compact(messages)

    expect(result).toHaveLength(4)
  })

  test("no-op when new messages below threshold", async () => {
    const llm = new MockLLMAdapter()
    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 4,
      compactThreshold: 20,
    })

    const messages = makeContextMessages(10)
    const result = await compactor.compact(messages)

    expect(result).toHaveLength(10)
    expect(llm.requests).toHaveLength(0)
  })

  test("compacts when new messages exceed threshold", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Summary of conversation." })

    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 4,
      compactThreshold: 3,
    })

    const messages = makeContextMessages(12)
    const result = await compactor.compact(messages)

    expect(result).toHaveLength(5)
    expect(result[0].role).toBe("system")
    expect((result[0] as { content: string }).content).toContain("Summary of conversation.")
    expect(llm.requests).toHaveLength(1)
  })

  test("performs incremental compaction on second call", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "First summary." })
    llm.addResponse({ text: "Updated summary." })

    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 3,
    })

    const messages1 = makeContextMessages(8)
    await compactor.compact(messages1)

    const messages2 = [...messages1, ...makeContextMessages(6)]
    const result = await compactor.compact(messages2)

    expect(llm.requests).toHaveLength(2)
    const secondRequest = llm.requests[1]
    expect(secondRequest.messages[0].content).toContain("Existing summary:")
    expect(secondRequest.messages[0].content).toContain("First summary.")

    expect(result[0].role).toBe("system")
    expect((result[0] as { content: string }).content).toContain("Updated summary.")
  })

  test("reset clears internal state", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Summary 1" })
    llm.addResponse({ text: "Summary 2" })

    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 3,
    })

    await compactor.compact(makeContextMessages(8))
    compactor.reset()

    const messages2 = makeContextMessages(8)
    await compactor.compact(messages2)

    const secondRequest = llm.requests[1]
    expect(secondRequest.messages[0].content).not.toContain("Existing summary:")
  })

  test("passes focusHint to LLM prompt", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Focused summary." })

    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 2,
    })

    await compactor.compact(makeContextMessages(8), "Revit wall placement")

    const request = llm.requests[0]
    expect(request.messages[0].content).toContain("Focus especially on: Revit wall placement")
  })

  test("returns existing summary for messages below threshold", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Existing summary here." })

    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 4,
      compactThreshold: 3,
    })

    const messages1 = makeContextMessages(10)
    await compactor.compact(messages1)

    const messages2 = [...messages1, userMsg("one more")]
    const result = await compactor.compact(messages2)

    expect(llm.requests).toHaveLength(1)
    expect(result[0].role).toBe("system")
    expect((result[0] as { content: string }).content).toContain("Existing summary here.")
  })
})

describe("compactor wiring pin (F-10)", () => {
  test("internal send traverses the injected adapter", async () => {
    const seen: string[] = []
    const inner = new MockLLMAdapter()
    inner.addResponse({ text: "wired summary" })
    const governedShape = {
      stream: async (request: Parameters<typeof inner.stream>[0]) => {
        seen.push(String(request.model))
        return inner.stream(request)
      },
    }

    const compactor = new LLMCompactor(governedShape, { preserveLastN: 1 })
    const result = await compactor.compact([
      userMsg("old"),
      userMsg("latest"),
    ])

    expect(seen).toEqual(["default"])
    expect((result[0] as { content: string }).content).toContain("wired summary")
  })
})

describe("proof-derived context cores", () => {
  const pruner = new DefaultPruner()

  test("prune drops every droppable message when nothing fits", () => {
    const messages: Message[] = [userMsg("x".repeat(400))]

    const result = pruner.prune(messages, {
      maxTokens: 1,
      preserveSystemPrompt: false,
      preserveLastN: 0,
    })

    expect(result).toHaveLength(0)
  })

  test("prune keeps system and tail untouched when already under limit", () => {
    const messages: Message[] = [systemMsg("s"), userMsg("hi")]

    const result = pruner.prune(messages, {
      maxTokens: 100_000,
      preserveSystemPrompt: true,
      preserveLastN: 1,
    })

    expect(result).toEqual(messages)
  })

  test("prune treats head system as droppable when preservation is off", () => {
    const messages: Message[] = [
      systemMsg("x".repeat(200)),
      userMsg("y".repeat(200)),
      userMsg("recent"),
    ]

    const result = pruner.prune(messages, {
      maxTokens: 55,
      preserveSystemPrompt: false,
      preserveLastN: 1,
    })

    expect(result.some((m) => m.role === "system")).toBe(false)
    expect(result).toHaveLength(2)
    expect(result[0]).toBe(messages[1])
    expect(result[1]).toBe(messages[2])
  })

  test("transcript skips non-text assistant parts", () => {
    const msg = {
      role: "assistant",
      content: [
        { type: "text", text: "a" },
        { type: "tool_call", id: "1", name: "f", args: {} },
      ],
    } as unknown as Message

    expect(buildTranscript([msg])).toBe("Assistant: a")
  })

  test("streaming compacts when new count exactly meets threshold", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "Boundary summary." })

    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 3,
    })

    const result = await compactor.compact(makeContextMessages(5))

    expect(llm.requests).toHaveLength(1)
    expect(result[0].role).toBe("system")
    expect((result[0] as { content: string }).content).toContain("Boundary summary.")
  })
})

describe("context drift and estimator edges (RR-17)", () => {
  const numbered = (n: number, off = 0): Message[] =>
    Array.from({ length: n }, (_, i) => userMsg(`m${off + i}`))

  test("adopting caller: repeated compaction is stable with one LLM call", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "SUM1" })
    llm.addResponse({ text: "SUM2" })
    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 3,
    })
    let cur = await compactor.compact(numbered(8))
    const once = JSON.stringify(cur)
    cur = await compactor.compact(cur)
    cur = await compactor.compact(cur)
    expect(llm.requests).toHaveLength(1)
    expect(JSON.stringify(cur)).toBe(once)
    expect(cur).toHaveLength(3)
  })

  test("appending below threshold keeps summary plus unsummarized slice", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "SUM1" })
    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 3,
    })
    const base = numbered(8)
    await compactor.compact(base)
    const out = await compactor.compact([...base, ...numbered(2, 8)])
    expect(llm.requests).toHaveLength(1)
    expect(out).toHaveLength(5)
    expect((out[0] as { content: string }).content).toContain("SUM1")
    expect(out.slice(1).map((m) => (m as { content: string }).content)).toEqual([
      "m6",
      "m7",
      "m8",
      "m9",
    ])
  })

  test("incremental prompt carries existing summary and new transcript", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "SUM1" })
    llm.addResponse({ text: "SUM2" })
    const compactor = new StreamingCompactor(llm, {
      preserveLastN: 2,
      compactThreshold: 3,
    })
    const base = numbered(8)
    await compactor.compact(base)
    await compactor.compact([...base, ...numbered(4, 8)])
    expect(llm.requests).toHaveLength(2)
    const second = llm.requests[1].messages[0] as { content: string }
    expect(second.content).toContain("Existing summary:\nSUM1")
    expect(second.content).toContain("New conversation to integrate:")
    expect(second.content).toContain("m9")
  })

  test("preserveLastN 0 compacts everything in both compactors", async () => {
    const llm = new MockLLMAdapter()
    llm.addResponse({ text: "S-SUM" })
    llm.addResponse({ text: "L-SUM" })
    const streaming = new StreamingCompactor(llm, {
      preserveLastN: 0,
      compactThreshold: 2,
    })
    const outStreaming = await streaming.compact(numbered(10))
    expect(outStreaming).toHaveLength(1)
    expect((outStreaming[0] as { content: string }).content).toContain("S-SUM")

    const llmCompactor = new LLMCompactor(llm, { preserveLastN: 0 })
    const outLlm = await llmCompactor.compact(numbered(10))
    expect(outLlm).toHaveLength(1)
    expect((outLlm[0] as { content: string }).content).toContain("L-SUM")
  })

  test("degenerate charsPerToken estimates are pinned as measured", () => {
    expect(new CharBasedEstimator(0).estimate([userMsg("m0")])).toBe(Infinity)
    expect(new CharBasedEstimator(-2).estimate([userMsg("m0")])).toBe(-1)
  })
})
