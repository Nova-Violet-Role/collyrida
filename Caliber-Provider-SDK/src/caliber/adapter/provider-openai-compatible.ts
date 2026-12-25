// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import * as compatibleModule from "@ai-sdk/openai-compatible"
import { createCaliber } from "./provider.ts"
import type { CaliberProviderOptions, GovernableProvider, UpstreamFactory } from "./provider.ts"

/**
 * The jsonc target for an openai-compatible provider governed by Caliber.
 *
 * This is the binding that matters for a fleet: the same governed policy applies
 * to every endpoint, and because each endpoint is its own scope, a slow server
 * cannot spend the budget of a fast one.
 *
 * Like `provider-openai.ts`, the upstream SDK is imported STATICALLY because the
 * loader does not await, and the factory is located by the same `create` prefix
 * rule so a rename in the SDK does not break this file.
 *
 *   "caliber-eu": {
 *     "npm": "file:///.../dist/adapter/provider-openai-compatible.js",
 *     "options": { "name": "eu-1", "baseURL": "https://eu.example.com/v1", "apiKey": "{env:KEY}" },
 *     "models": { "my-model": {} }
 *   }
 *
 * @module
 */
const upstream = ((): UpstreamFactory => {
  const entry = Object.entries(compatibleModule).find(([key]) => key.startsWith("create"))
  if (!entry)
    throw new Error("caliber provider-openai-compatible: the SDK exposes no export starting with `create`")
  return entry[1] as UpstreamFactory
})()

/** Build an OpenAI-compatible provider governed by Caliber. The jsonc loader target. */
export function createCaliberCompatibleProvider(options: CaliberProviderOptions): GovernableProvider {
  // The provider's own count is what the governor must charge: without it the
  // adapter can only estimate the request, and the estimate is a fraction of
  // the bill. A compatible gateway reports the count when it is asked, so the
  // adapter asks. A caller can still turn it off by passing its own value.
  return createCaliber({ tin: "bulk", includeUsage: true, ...options, upstream })
}

export type { CaliberProviderOptions }
