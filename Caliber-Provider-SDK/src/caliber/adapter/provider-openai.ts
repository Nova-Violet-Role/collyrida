// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import * as openaiModule from "@ai-sdk/openai"
import { createCaliber } from "./provider.js"
import type { CaliberProviderOptions, UpstreamFactory } from "./provider.js"

/**
 * The jsonc target for an OpenAI provider governed by Caliber.
 *
 * The fork's loader imports this module, finds the first export whose name
 * starts with `create` — `createCaliberProvider` — and calls it with ONE object.
 * That is why this file exists separately from `provider.ts`: the upstream SDK
 * is imported STATICALLY here, because the loader does not await, so a package
 * name resolved at runtime would hand back a promise where a provider is
 * expected.
 *
 * The upstream factory is located by the SAME prefix rule the loader uses, so
 * this file survives a rename in the SDK as long as it keeps a `create` export.
 *
 * A config entry then reads:
 *
 *   "caliber-openai": {
 *     "npm": "file:///.../dist/adapter/provider-openai.js",
 *     "options": { "apiKey": "{env:OPENAI_API_KEY}" },
 *     "models": { "gpt-4o": {} }
 *   }
 */
const upstream = ((): UpstreamFactory => {
  const entry = Object.entries(openaiModule).find(([key]) => key.startsWith("create"))
  if (!entry) throw new Error("caliber provider-openai: the SDK exposes no export starting with `create`")
  return entry[1] as UpstreamFactory
})()

export function createCaliberProvider(options: CaliberProviderOptions) {
  return createCaliber({ ...options, upstream })
}

export type { CaliberProviderOptions }
