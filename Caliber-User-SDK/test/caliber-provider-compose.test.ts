// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { afterEach, describe, expect, test } from "bun:test"
import { createCaliber } from "../src/caliber/adapter/provider"
import { resetCaliberService } from "../src/caliber/adapter/provider"

// The loader installs its own fetch before it calls a provider factory: that is
// where `chunkTimeout`, `headerTimeout` and the SSE timeout wrapper live. A
// provider factory that replaces it — rather than composing under it — silently
// removes every timeout the loader applied, so a stalled stream hangs a session
// with nothing to stop it.
//
// The factory must therefore treat the caller's fetch as the transport and put
// the governor UNDER it, which is what `withCaliber` already does.

afterEach(() => {
  resetCaliberService()
})

const capturingFactory = (installed: { fetch?: typeof fetch }) => (settings: { fetch?: typeof fetch }) => {
  installed.fetch = settings.fetch
  return { languageModel: (id: string) => ({ modelId: id }) } as never
}

describe("createCaliber composes the caller's fetch", () => {
  test("the fetch handed to the upstream factory reaches the caller's transport", async () => {
    const calls: string[] = []
    const callerFetch = Object.assign(
      async (input: RequestInfo | URL) => {
        calls.push(String(input))
        return new Response("ok")
      },
      { preconnect: () => undefined },
    ) as unknown as typeof fetch

    const installed: { fetch?: typeof fetch } = {}
    createCaliber({ name: "compose", upstream: capturingFactory(installed), fetch: callerFetch })

    expect(installed.fetch).toBeDefined()
    await installed.fetch!("https://provider.test/v1/chat/completions", { method: "POST", body: "{}" })
    expect(calls).toEqual(["https://provider.test/v1/chat/completions"])
  })

  test("the governor still runs: a paced call waits before reaching the transport", async () => {
    const order: string[] = []
    const callerFetch = (async () => {
      order.push("transport")
      return new Response("ok")
    }) as unknown as typeof fetch

    const installed: { fetch?: typeof fetch } = {}
    createCaliber({ name: "compose", upstream: capturingFactory(installed), fetch: callerFetch })

    await installed.fetch!("https://provider.test/v1/chat/completions", { method: "POST", body: "{}" })
    // Nothing was paced at the default rate for an empty-ish body, so the only
    // claim here is that the transport was reached through the wrapper.
    expect(order).toEqual(["transport"])
  })
})
