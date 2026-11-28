import { describe, expect, test } from "bun:test"
import { EndpointPool } from "../src/caliber/pool"

describe("pool: failover routing", () => {
  test("a fresh pool routes to the first endpoint", () => {
    const pool = new EndpointPool(["https://eu", "https://us"])
    expect(pool.pick()).toBe("https://eu")
  })

  test("a failing endpoint is demoted and traffic moves", () => {
    const pool = new EndpointPool(["https://eu", "https://us"], { failuresToDemote: 2 })
    pool.reportLoss("https://eu")
    expect(pool.pick()).toBe("https://eu") // one failure is not enough
    pool.reportLoss("https://eu")
    expect(pool.pick()).toBe("https://us") // demoted
  })

  test("the last healthy endpoint is never demoted away", () => {
    // Demoting the only remaining endpoint would leave nowhere to send, so the
    // pool keeps it and reports the problem instead of refusing service.
    const pool = new EndpointPool(["https://eu"], { failuresToDemote: 1 })
    pool.reportLoss("https://eu")
    expect(pool.pick()).toBe("https://eu")
    expect(pool.state().demoted).toContain("https://eu")
  })

  test("success clears the failure count", () => {
    const pool = new EndpointPool(["https://eu", "https://us"], { failuresToDemote: 2 })
    pool.reportLoss("https://eu")
    pool.reportSuccess("https://eu")
    pool.reportLoss("https://eu")
    expect(pool.pick()).toBe("https://eu")
  })

  test("a demoted endpoint returns after its cooldown", () => {
    let now = 0
    const pool = new EndpointPool(["https://eu", "https://us"], {
      failuresToDemote: 1,
      cooldownMs: 1_000,
      now: () => now,
    })
    pool.reportLoss("https://eu")
    expect(pool.pick()).toBe("https://us")
    now += 1_001
    expect(pool.pick()).toBe("https://eu")
  })

  test("failures do not reroute until the demotion threshold", () => {
    // Failover is about SUSTAINED failure. A single loss leaves the endpoint in
    // service and in its declared position: routing on one failure flaps, and
    // flapping is worse than a slightly loaded endpoint (RRD-24).
    const pool = new EndpointPool(["https://a", "https://b", "https://c"], { failuresToDemote: 5 })
    pool.reportLoss("https://a")
    pool.reportLoss("https://a")
    pool.reportLoss("https://b")
    expect(pool.pick()).toBe("https://a")
  })

  test("an empty pool picks nothing", () => {
    expect(new EndpointPool([]).pick()).toBeUndefined()
  })

  test("state reports every endpoint with its health", () => {
    const pool = new EndpointPool(["https://eu", "https://us"], { failuresToDemote: 1 })
    pool.reportLoss("https://eu")
    const state = pool.state()
    expect(state.endpoints.length).toBe(2)
    expect(state.demoted).toContain("https://eu")
    expect(state.healthy).toContain("https://us")
  })
})
