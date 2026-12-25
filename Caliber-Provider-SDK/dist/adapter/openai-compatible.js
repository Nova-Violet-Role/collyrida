// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
/**
 * Drop-in binding for the `@ai-sdk/openai-compatible` provider.
 *
 * The consumer passes their existing factory through:
 *
 *   import { create[OI]Compatible } from "@ai-sdk/openai-compatible"
 *   import { caliberCompatibleProvider } from "caliber-provider-sdk/adapter/openai-compatible"
 *
 *   const provider = caliberCompatibleProvider(
 *     create[OI]Compatible,
 *     { name: "my-gateway", baseURL: "https://...", apiKey: process.env.KEY },
 *     {},
 *     caliber,
 *   )
 *
 * This is the binding that matters most for a multi-server deployment: the same
 * governed policy applies to every endpoint, and because each endpoint is its
 * own scope, a slow server cannot spend the budget of a fast one.
 *
 * Compatible endpoints vary in how they report overload. If yours returns a
 * status the governor does not treat as a loss signal, pass `extraLossStatus`
 * and it will be fed to the YeAH penalty as overload.
 */
import { caliberFetch, governedModel, withCaliber } from "./caliber-adapter";
/**
 * Wrap the compatible provider factory so the provider it returns is governed.
 *
 * Compatible endpoints are commonly a gateway in front of several upstreams. The
 * tin defaults to `interactive` because a caller reaching this binding is
 * usually serving a human turn; pass `{ tin: "bulk" }` for batch work.
 */
export function caliberCompatibleProvider(factory, settings, options, caliber) {
    return withCaliber(factory, settings, options, caliber);
}
/**
 * Govern a provider instance the caller already built. See the note in
 * `adapter/openai.ts` — prefer the factory form, because at the model level the
 * tin and flow are not visible.
 */
export function governedCompatibleProvider(provider, caliber, options) {
    const tin = options?.tin ?? "interactive";
    const flow = options?.flow ?? "default";
    const modelFactories = new Set([
        "chat",
        "completion",
        "embedding",
        "languageModel",
        "textEmbedding",
        "imageModel",
    ]);
    return new Proxy(provider, {
        get(target, prop, receiver) {
            const value = Reflect.get(target, prop, receiver);
            if (typeof value !== "function")
                return value;
            if (typeof prop !== "string" || !modelFactories.has(prop))
                return value;
            return (id) => governedModel(value.call(target, id), caliber, { tin, flow });
        },
    });
}
export { caliberFetch, governedModel };
//# sourceMappingURL=openai-compatible.js.map