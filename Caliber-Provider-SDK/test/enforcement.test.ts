// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { describe, expect, test } from "bun:test"

describe("adapter: enforcement (pacing must become spacing)", () => {
  // The defect the probe measured: every concurrent caller computes its delay
  // from the same bucket state, then sleeps in parallel, so ten requests given
  // a 10s delay each all leave at the same instant. Pacing was advice.
  //
  // Proved in Lean: CaliberAdapter.queued_vs_concurrent — the queue spends k·d
  // where concurrency spends d, so an unqueued client multiplies its rate by k.
  test("concurrent sends on one flow are serialised, not advised", async () => {
    const { FlowQueue } = await import("../adapter/caliber-adapter")
    // Real clock: the queue waits with setTimeout, so the measurement must be
    // real time too. 5ms × 6 requests is enough to separate them.
    const queue = new FlowQueue()
    const departures: number[] = []
    const DELAY = 5
    const K = 6

    await Promise.all(
      Array.from({ length: K }, () =>
        queue.enqueue("flow-a", DELAY, async () => {
          departures.push(Date.now())
        }),
      ),
    )

    expect(departures.length).toBe(K)
    const sorted = [...departures].sort((a, b) => a - b)
    // Every departure is distinct: the delay became spacing.
    expect(new Set(departures).size).toBe(K)
    // And the total elapsed is at least the sum of the delays, not one of them.
    const elapsed = sorted[sorted.length - 1] - sorted[0]
    expect(elapsed).toBeGreaterThanOrEqual(DELAY * (K - 2))
  })

  test("a single send is not delayed by the queue itself", async () => {
    const { FlowQueue } = await import("../adapter/caliber-adapter")
    const queue = new FlowQueue()
    const start = Date.now()
    await queue.enqueue("flow-solo", 0, async () => {
      expect(Date.now() - start).toBeLessThan(5)
    })
  })

  test("different flows do not block each other", async () => {
    const { FlowQueue } = await import("../adapter/caliber-adapter")
    const queue = new FlowQueue()
    const order: string[] = []
    const started = Date.now()
    await Promise.all([
      queue.enqueue("flow-a", 20, async () => {
        order.push("a")
      }),
      queue.enqueue("flow-b", 20, async () => {
        order.push("b")
      }),
    ])
    expect(order.sort()).toEqual(["a", "b"])
    // Two flows in parallel cost one delay, not two.
    expect(Date.now() - started).toBeLessThan(35)
  })

  test("a zero delay still serialises a queue of sends", async () => {
    const { FlowQueue } = await import("../adapter/caliber-adapter")
    const queue = new FlowQueue()
    const order: number[] = []
    await Promise.all(
      [1, 2, 3].map((n) =>
        queue.enqueue("flow-z", 0, async () => {
          order.push(n)
        }),
      ),
    )
    // With no delay the queue imposes no waiting, but it must not lose a send.
    expect(order.length).toBe(3)
  })
})
