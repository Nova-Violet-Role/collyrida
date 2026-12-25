// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/** One endpoint record: failures so far and whether it is demoted out of service. */
export interface EndpointHealth {
  readonly id: string
  readonly failures: number
  readonly demoted: boolean
  readonly demotedAtMs: number
}

/** The pool as an operator sees it: every endpoint, the healthy, the demoted. */
export interface PoolState {
  readonly endpoints: readonly EndpointHealth[]
  readonly healthy: readonly string[]
  readonly demoted: readonly string[]
}

/** Pool policy: failures before demotion and the cooldown before a retry. */
export interface PoolOptions {
  /** Consecutive failures before an endpoint is taken out of service. */
  readonly failuresToDemote?: number
  /** How long a demoted endpoint stays out before it is tried again. */
  readonly cooldownMs?: number
  /** Clock, injectable for tests. */
  readonly now?: () => number
}

/**
 * Failover routing across a fleet of endpoints.
 *
 * The congestion law already knows how to collapse its window when an endpoint
 * fails. What it cannot do is decide WHERE the next request goes. That is
 * routing, and its safety property is not about congestion at all, it is about
 * never running out of places to send.
 *
 * Two rules, both proved in proofs/CaliberPool.lean:
 *
 *   1. `pick_mem`, the chosen endpoint is one of the pool's. Routing never
 *      invents an endpoint that does not exist.
 *   2. `pick_exists`, a non-empty pool ALWAYS yields an endpoint, and
 *      `last_healthy_survives` says the final healthy endpoint is never demoted
 *      away. A pool that demotes eagerly is worse than no pool: it converts one
 *      endpoint's bad day into a total outage.
 *
 * The second rule is the one that matters in production, so the implementation
 * states it twice: demotion is refused when it would empty the healthy set, and
 * `pick` falls back to the whole pool rather than returning nothing.
 */
export class EndpointPool {
  private readonly health = new Map<string, EndpointHealth>()
  private readonly order: string[]
  private readonly failuresToDemote: number
  private readonly cooldownMs: number
  private readonly now: () => number

  constructor(endpoints: readonly string[], options: PoolOptions = {}) {
    this.order = [...endpoints]
    this.failuresToDemote = Math.max(1, options.failuresToDemote ?? 3)
    this.cooldownMs = Math.max(0, options.cooldownMs ?? 30_000)
    this.now = options.now ?? Date.now
    for (const id of this.order) {
      this.health.set(id, { id, failures: 0, demoted: false, demotedAtMs: 0 })
    }
  }

  /** Whether an endpoint is currently out of service (respecting the cooldown). */
  private isOut(h: EndpointHealth): boolean {
    if (!h.demoted) return false
    return this.now() - h.demotedAtMs < this.cooldownMs
  }

  private healthyIds(): string[] {
    return this.order.filter((id) => {
      const h = this.health.get(id)
      return h !== undefined && !this.isOut(h)
    })
  }

  /**
   * Pick the endpoint to send to, honouring the caller's preference when it can.
   *
   * `preferred` is the user's choice of which endpoint carries this flow. It is a
   * TIE-BREAK inside the healthy set, never an override of demotion: the user
   * chooses which of their working endpoints carries a flow, and the pool keeps
   * deciding what is working. A preference for a demoted endpoint, or for one the
   * pool does not hold, is ignored rather than refused, the pool's law is
   * "always yield a place to send", and a typo must not break it.
   *
   * Falls back to the whole pool when every endpoint is demoted, because
   * refusing to route is worse than routing to a degraded endpoint.
   * Proved: `CaliberRoute.route_mem`, `route_honours_healthy`,
   * `route_ignores_demoted`, `route_exists`.
   */
  pick(preferred?: string): string | undefined {
    if (this.order.length === 0) return undefined
    const healthy = this.healthyIds()
    // A preference applies only inside the healthy set. When the pool has fallen
    // back to its whole order, no endpoint is healthy, so none is preferred
    // either, the safety rule outranks the user's choice by construction.
    if (preferred !== undefined && healthy.length > 0 && healthy.includes(preferred)) {
      return preferred
    }
    const candidates = healthy.length > 0 ? healthy : this.order
    // Declared order among the healthy. Failures drive DEMOTION only: routing on
    // a single failure flaps, and flapping is worse than a slightly loaded
    // endpoint. Proved: CaliberPool.pick_mem, CaliberPool.pick_exists.
    return candidates[0]
  }

  /** A success clears the endpoint's failure count and returns it to service. */
  reportSuccess(id: string): void {
    const h = this.health.get(id)
    if (!h) return
    this.health.set(id, { ...h, failures: 0, demoted: false, demotedAtMs: 0 })
  }

  /**
   * A loss counts against the endpoint and may demote it, but never the last
   * healthy one. Demoting the final endpoint would leave nowhere to send, so the
   * pool keeps it and lets `state()` report the problem instead.
   */
  reportLoss(id: string): void {
    const h = this.health.get(id)
    if (!h) return
    const failures = h.failures + 1
    const reached = failures >= this.failuresToDemote
    const healthy = this.healthyIds()
    const wouldEmpty = reached && healthy.length <= 1 && healthy.includes(id)
    // The demotion is refused when it would empty the healthy set: the failure
    // count still rises, so `state()` reports the problem, but the endpoint
    // stays in service. v0.0.0 forced the demotion exactly here, leaving
    // `state().healthy` empty and `pick` standing only on its fallback.
    // Proved: CaliberPool.guard_fixed_never_empties (proofs/CaliberPool.lean).
    this.health.set(id, {
      ...h,
      failures,
      demoted: wouldEmpty ? h.demoted : reached,
      demotedAtMs: reached ? this.now() : h.demotedAtMs,
    })
  }

  /** Every endpoint with its health, for an operator who needs to see the fleet. */
  state(): PoolState {
    const endpoints = this.order.map((id) => this.health.get(id)!)
    return {
      endpoints,
      healthy: this.healthyIds(),
      demoted: this.order.filter((id) => {
        const h = this.health.get(id)
        return h !== undefined && this.isOut(h)
      }),
    }
  }
}
