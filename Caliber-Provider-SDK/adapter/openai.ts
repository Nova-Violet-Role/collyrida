// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/**
 * Drop-in binding for the [OI] AI SDK provider.
 *
 * The consumer passes their existing factory through:
 *
 *   import { create[OI] } from "@ai-sdk/openai"
 *   import { caliberProvider } from "caliber-provider-sdk/adapter/openai"
 *
 *   const openai = caliberProvider(create[OI], { apiKey: process.env.OPENAI_API_KEY }, {}, caliber)
 *
 * The result is exactly what the factory returns — same provider, same `.chat()`
 * and `.responses()` methods — with the governed fetch installed and the tin and
 * flow headers defaulted.
 *
 * The factory is passed in rather than imported, so this file pins no AI SDK
 * version and the consumer keeps using the SDK they already have.
 */
import { caliberFetch, governedModel, withCaliber } from "./caliber-adapter"
import type { CaliberOptions } from "./caliber-adapter"
import type { Caliber } from "../src/caliber/service"

/** The shape any AI SDK provider factory satisfies. */
export interface ProviderFactory<S, P> {
  (settings: S): P
}

/**
 * Wrap the provider factory so the provider it returns is governed.
 *
 * `settings.fetch` is composed, not replaced: a caller who passes their own
 * fetch gets theirs on top, with the governor underneath.
 */
export function caliberProvider<S extends { fetch?: typeof fetch }, P>(
  factory: ProviderFactory<S, P>,
  settings: S | undefined,
  options: CaliberOptions | undefined,
  caliber: Caliber.Interface,
): P {
  return withCaliber(factory, settings, options, caliber)
}

/**
 * Govern a provider instance the caller already built.
 *
 * The escape hatch for code that receives a provider rather than creating one.
 * It cannot rebuild the provider, so it wraps each model factory at the model
 * level instead. Prefer the factory form above: at the model level the tin and
 * flow are not visible, so calls pace as `bulk`.
 */
export function governedProvider<P extends object>(
  provider: P,
  caliber: Caliber.Interface,
  options?: CaliberOptions,
): P {
  const tin = options?.tin ?? "interactive"
  const flow = options?.flow ?? "default"
  const modelFactories = new Set(["chat", "responses", "completion", "embedding", "languageModel", "textEmbedding"])
  return new Proxy(provider, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      if (typeof value !== "function") return value
      if (typeof prop !== "string" || !modelFactories.has(prop)) return value
      return (id: string) => governedModel(value.call(target, id), caliber, { tin, flow })
    },
  }) as P
}

export { caliberFetch, governedModel }
export type { CaliberOptions }
