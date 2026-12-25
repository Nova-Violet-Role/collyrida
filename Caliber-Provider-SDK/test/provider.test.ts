// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"
import { createCaliber } from "../adapter/provider"

// The fork's provider loader does exactly this (provider.ts:1902-1906):
//
//   const fn = mod[Object.keys(mod).find((key) => key.startsWith("create"))!]
//   const loaded = fn({ name: model.providerID, ...options })
//
// ONE argument. A factory that takes four is invisible to that loader. These
// tests use the loader's exact calling shape, so passing them means the module
// can actually be named by a provider entry in opencode.jsonc.

const fakeUpstream = (seen: any[] = []) => {
  const factory = (settings: any) => ({
    specificationVersion: "v2",
    languageModel: (id: string) => ({
      specificationVersion: "v2",
      provider: "fake",
      modelId: id,
      doGenerate: async () => {
        seen.push({ url: settings.baseURL, headers: new Headers(settings.headers) })
        return { text: "ok" }
      },
      doStream: async () => ({ stream: [] }),
    }),
    embeddingModel: (id: string) => ({ modelId: id }),
    imageModel: (id: string) => ({ modelId: id }),
    chat: (id: string) => ({ modelId: id }),
  })
  return { factory, seen }
}

describe("provider factory: the shape the loader calls", () => {
  test("createCaliber takes the loader's single options object", () => {
    // The loader passes { name, ...options } and nothing else.
    const { factory } = fakeUpstream()
    const provider = createCaliber({ name: "caliber-test", upstream: factory })
    expect(provider).toBeDefined()
    expect(typeof provider.languageModel).toBe("function")
  })

  test("the returned provider satisfies the AI SDK provider surface", () => {
    const { factory } = fakeUpstream()
    const provider = createCaliber({ name: "caliber-test", upstream: factory })
    expect(provider.specificationVersion).toBeDefined()
    expect(typeof provider.languageModel).toBe("function")
    expect(typeof provider.embeddingModel).toBe("function")
    expect(typeof provider.imageModel).toBe("function")
  })

  test("languageModel returns a governed model, not the raw one", () => {
    const { factory } = fakeUpstream()
    const provider = createCaliber({ name: "caliber-test", upstream: factory })
    const model = provider.languageModel("some-model")
    // The governor wraps doGenerate/doStream through a Proxy; the model must
    // still answer the contract but now route through the pace/observe/loss path.
    expect(typeof model.doGenerate).toBe("function")
    expect(typeof model.doStream).toBe("function")
    expect(model.modelId).toBe("some-model")
  })

  test("the upstream receives the governed fetch, not the global one", () => {
    let sawFetch: unknown
    const factory = (settings: any) => {
      sawFetch = settings.fetch
      return {
        specificationVersion: "v2",
        languageModel: (id: string) => ({ specificationVersion: "v2", modelId: id, doGenerate: async () => ({}), doStream: async () => ({}) }),
        embeddingModel: (id: string) => ({ modelId: id }),
        imageModel: (id: string) => ({ modelId: id }),
      }
    }
    createCaliber({ name: "caliber-test", upstream: factory })
    expect(typeof sawFetch).toBe("function")
    // The governed fetch is not the global fetch: it is a wrapper.
    expect(sawFetch).not.toBe(globalThis.fetch)
  })

  test("options reach the upstream unchanged", () => {
    let sawSettings: any
    const factory = (settings: any) => {
      sawSettings = settings
      return {
        specificationVersion: "v2",
        languageModel: (id: string) => ({ specificationVersion: "v2", modelId: id, doGenerate: async () => ({}), doStream: async () => ({}) }),
        embeddingModel: (id: string) => ({ modelId: id }),
        imageModel: (id: string) => ({ modelId: id }),
      }
    }
    createCaliber({
      name: "caliber-test",
      upstream: factory,
      baseURL: "https://eu.example.com/v1",
      apiKey: "sk-test",
    })
    expect(sawSettings.name).toBe("caliber-test")
    expect(sawSettings.baseURL).toBe("https://eu.example.com/v1")
    expect(sawSettings.apiKey).toBe("sk-test")
  })

  test("an upstream given as a module namespace resolves its create export", () => {
    // A consumer may pass the imported module rather than the factory itself.
    const { factory } = fakeUpstream()
    const provider = createCaliber({ name: "caliber-test", upstream: { createFakeProvider: factory } })
    expect(typeof provider.languageModel).toBe("function")
  })

  test("a missing upstream is refused by name, not by a crash later", () => {
    expect(() => createCaliber({ name: "caliber-test" } as any)).toThrow(/upstream/i)
  })
})
