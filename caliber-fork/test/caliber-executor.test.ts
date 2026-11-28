import { describe, expect } from "bun:test"
import { Duration, Effect, Layer } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/unstable/http"
import { RequestExecutor } from "../src/route"
import { Caliber } from "../src/caliber/service"
import { testEffect } from "./lib/effect"

const request = HttpClientRequest.post("https://provider.test/v1/chat")
const SCOPE = "https://provider.test/v1/chat"

const clientLayer = (handler: (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<HttpClientResponse.HttpClientResponse>) =>
  Layer.succeed(HttpClient.HttpClient, HttpClient.make(handler))

const makeIt = (handler: (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<HttpClientResponse.HttpClientResponse>) =>
  testEffect(
    RequestExecutor.layer.pipe(
      Layer.provideMerge(Caliber.layerWith({ enabled: true, targetLatencyMs: 10, codelIntervalSamples: 8 })),
      Layer.provide(clientLayer(handler)),
    ),
  )

const okHandler = () =>
  Effect.gen(function* () {
    yield* Effect.sleep(Duration.millis(1))
    return HttpClientResponse.fromWeb(request, new Response("ok"))
  })

describe("RequestExecutor + Caliber (enabled)", () => {
  const it = makeIt(okHandler)

  it.live("observes clean turns and grows the window", () =>
    Effect.gen(function* () {
      const executor = yield* RequestExecutor.Service
      const caliber = yield* Caliber.Service
      for (let i = 0; i < 12; i++) {
        const response = yield* executor.execute(request)
        expect(response.status).toBe(200)
      }
      const window = yield* caliber.windowOf(SCOPE)
      expect(window).toBeGreaterThan(1)
    }),
  )

  const rateLimitIt = makeIt(() =>
    Effect.succeed(
      HttpClientResponse.fromWeb(request, new Response("rate limited", { status: 429, headers: { "retry-after": "0" } })),
    ),
  )

  rateLimitIt.live("feeds rate-limit loss and still surfaces the error", () =>
    Effect.gen(function* () {
      const executor = yield* RequestExecutor.Service
      const error = yield* executor.execute(request).pipe(Effect.flip)
      expect(error).toBeDefined()
    }),
  )

  let slow = false
  const pacingIt = makeIt(() =>
    Effect.gen(function* () {
      if (slow) yield* Effect.sleep(Duration.millis(80))
      else yield* Effect.sleep(Duration.millis(1))
      return HttpClientResponse.fromWeb(request, new Response("ok"))
    }),
  )

  pacingIt.live("paces before send when the governor signals congestion", () =>
    Effect.gen(function* () {
      const executor = yield* RequestExecutor.Service
      yield* executor.execute(request)
      slow = true
      yield* executor.execute(request)
      slow = false
      const start = Date.now()
      yield* executor.execute(request)
      const elapsed = Date.now() - start
      expect(elapsed).toBeGreaterThanOrEqual(40)
    }),
  )
})

describe("Caliber stats service", () => {
  const it = testEffect(Caliber.layerWith({ enabled: true, targetLatencyMs: 10, codelIntervalSamples: 8 }))

  it.live("stats reflect observed turns, pacing and loss", () =>
    Effect.gen(function* () {
      const caliber = yield* Caliber.Service
      yield* caliber.observe(SCOPE, 5)
      yield* caliber.observe(SCOPE, 3_000)
      const pace = yield* caliber.paceDelayMs(SCOPE, "bulk")
      expect(pace).toBeGreaterThan(0)
      const s = yield* caliber.stats(SCOPE)
      expect(s?.pacedCount).toBe(1)
      expect(s?.lossCount).toBe(0)
      expect(s?.mode).toBeDefined()
      expect(s?.flowRatePerMin).toBeGreaterThan(0)
      yield* caliber.onLoss(SCOPE, "rate-limit")
      const s2 = yield* caliber.stats(SCOPE)
      expect(s2?.lossCount).toBe(1)
      expect(yield* caliber.scopes()).toContain(SCOPE)
    }),
  )

  const disabledIt = testEffect(Caliber.layerWith({ enabled: false }))

  disabledIt.live("disabled service returns zeroed stats and no scopes", () =>
    Effect.gen(function* () {
      const caliber = yield* Caliber.Service
      expect(yield* caliber.isEnabled()).toBe(false)
      const s = yield* caliber.stats("any")
      expect(s?.pacedCount).toBe(0)
      expect(s?.lossCount).toBe(0)
      expect(s?.cwnd).toBe(0)
      expect(yield* caliber.scopes()).toEqual([])
    }),
  )
})
