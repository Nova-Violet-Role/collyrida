// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { Effect } from "effect"
import type { Cluster } from "./cluster.ts"
import type { EndpointPool } from "./pool.ts"
import type { Caliber } from "./service.ts"

/** One endpoint's line in the report. */
export interface EndpointReport {
  /** The endpoint's scope (origin + path), as the governor keys it. */
  readonly scope: string
  /** The congestion window, 1..16. A closed window means the fleet is backing off. */
  readonly window: number | null
  /** The law's current mode. */
  readonly mode: string | null
  /** Last measured round-trip in milliseconds. */
  readonly lastRttMs: number | null
  /** How many sends this endpoint has delayed. */
  readonly paced: number | null
  /** How many loss signals this endpoint has reported. */
  readonly losses: number | null
  /** Whether the pool still routes here. */
  readonly healthy: boolean
  /** Consecutive failures, as the pool counts them. */
  readonly failures: number
}

/** The fleet ceiling's line. */
export interface RootReport {
  /** The root bucket balance. Negative is normal: that balance IS the backpressure. */
  readonly tokens: number | null
  /** The burst allowance. */
  readonly burst: number | null
  /** The fleet's sustainable rate per minute. */
  readonly ratePerMin: number | null
}

/** The whole picture, in one object. */
export interface Report {
  readonly root: RootReport
  readonly endpoints: readonly EndpointReport[]
}

/** What a report aggregates: optionally a cluster, a pool, and the Effect service. */
export interface ReportInput {
  readonly cluster?: Cluster
  readonly pool?: EndpointPool
  /** The Effect service, if the caller holds one; used for per-scope stats. */
  readonly service?: () => Caliber.Interface
}

/**
 * One aggregate view of the governor, for an operator.
 *
 * A provider running a fleet needs to answer three questions without reading
 * logs: is the fleet at its ceiling, which endpoints are backing off, and which
 * are unhealthy. Each layer answers one, `Cluster.state()` the ceiling, the
 * governor's stats the windows, `EndpointPool.state()` the health, and this
 * joins them into a single JSON-serialisable object.
 *
 * Every field is `number | null`, never `number`. A missing layer contributes
 * `null`, not `0`: a zero balance says the fleet is empty, a null says nobody
 * measured it, and an operator must never be handed the first when the truth is
 * the second. Proved in proofs/CaliberReport.lean (`absent_is_not_zero`).
 */
export async function snapshot(input: ReportInput): Promise<Report> {
  const root: RootReport = input.cluster
    ? (() => {
        const state = input.cluster.state()
        return { tokens: state.tokens, burst: state.burst, ratePerMin: state.ratePerMin }
      })()
    : { tokens: null, burst: null, ratePerMin: null }

  const poolState = input.pool?.state()
  const healthOf = (scope: string) => {
    if (!poolState) return { healthy: true, failures: 0 }
    const entry = poolState.endpoints.find((e) => e.id === scope)
    if (!entry) return { healthy: true, failures: 0 }
    return { healthy: poolState.healthy.includes(scope), failures: entry.failures }
  }

  // The scopes come from the cluster when there is one, otherwise from the pool.
  const scopes = input.cluster
    ? input.cluster.state().scopes
    : (poolState?.endpoints.map((e) => e.id) ?? [])

  const caliber = input.service?.()
  const endpoints: EndpointReport[] = []
  for (const scope of scopes) {
    const health = healthOf(scope)
    // Read from the cluster when there is one: it owns the governor that
    // measured the traffic. The Effect service is a separate instance and would
    // report zeros for scopes it never saw, a zero that looks like data.
    const stats = input.cluster
      ? input.cluster.statsOf(scope)
      : caliber
        ? await Effect.runPromise(caliber.stats(scope))
        : undefined
    endpoints.push({
      scope,
      window: stats?.cwnd ?? null,
      mode: stats?.mode ?? null,
      lastRttMs: stats?.lastRttMs ?? null,
      paced: stats?.pacedCount ?? null,
      losses: stats?.lossCount ?? null,
      healthy: health.healthy,
      failures: health.failures,
    })
  }

  return { root, endpoints }
}
