// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

import { CoDel } from "./codel.js"
import { fairShare } from "./cake.js"
import { patienceOf, nestEnvelope } from "./envelope.js"
import { YeahLaw } from "./yeah.js"
import type { CaliberConfig, CaliberEnvelope, CaliberStats, CaliberWeights, LossSignal, Tin } from "./types.js"

interface Entry {
  readonly law: YeahLaw
  readonly codel: CoDel
  lastRttMs: number
  pacedCount: number
  lossCount: number
  chargedTokens: number
}

interface Bucket {
  tokens: number
  lastRefillMs: number
}

interface FlowState {
  readonly tin: Tin
  lastSeenMs: number
  /** What this flow has been charged for the turn in flight, or `undefined`
   * when no turn is in flight. `undefined` and `0` are different: a turn that
   * estimated nothing still owes the whole bill, and a settled turn owes
   * nothing at all. */
  pendingTokens: number | undefined
}

const MAX_PACE_MS = 10_000

/**
 * A token count the arithmetic may use: finite and not below zero.
 *
 * `Math.max`/`Math.min` pass NaN through untouched, so an unclamped NaN
 * charged NaN into `chargedTokens` permanently (fragment-6 probe,
 * 2026-12-25). A count that is not usable is no count at all.
 */
const usableCount = (n: number): number => (Number.isFinite(n) ? Math.max(0, n) : 0)

/** How long a quiet flow keeps its share before the others reclaim it. */
const FLOW_TTL_MS = 60_000

/**
 * Per-scope governor: one YeAH law + one CoDel early-signal tracker per
 * scope (a scope is a provider endpoint). The law's window scales the flow
 * through a token bucket per flow (a flow is a session); the bucket drains at
 * the flow's fair share of the window's rate and refills with its share of
 * the burst allowance. CoDel paces before the provider queue overflows.
 * Pure, synchronous, unit-testable — the Effect service wraps it.
 *
 * Fair share is the CAKE half: concurrent flows split the rate by tin weight
 * (interactive 100, bulk 50, probe 12), so a compaction burst cannot starve
 * the human turn. A flow that goes quiet for FLOW_TTL_MS gives its share
 * back. Nothing here writes a token cap; it only delays.
 *
 * The bucket is charged what the provider bills, in two steps: the request
 * estimate before the send (the pace must happen before the bytes) and the
 * provider's own bill after the response. A turn therefore ends charged what
 * it was billed, not what the request looked like.
 */
export class Governor {
  private readonly entries = new Map<string, Entry>()
  private readonly buckets = new Map<string, Bucket>()
  private readonly flows = new Map<string, Map<string, FlowState>>()
  /** The fence, nested with the user's own envelope. An envelope can only
   * tighten: `nest_le_fence` and `nest_of_user_exceeds` in
   * `proofs/EnvelopeNest.lean`. */
  private readonly effective: CaliberConfig
  /** The user's patience nested inside the hard cap, so it can only shorten a
   * wait. `patience_never_increases`, same file. */
  private readonly patienceMs: number
  /** The user's own class weights, when declared. `BucketShare` proves the
   * clamped weight is never negative and a zero total yields a zero share. */
  private readonly weights: CaliberWeights | undefined
  /** The other half of patience: a capped send is not sent at all. */
  private readonly deferWhenCapped: boolean = false

  constructor(
    private readonly cfg: CaliberConfig,
    private readonly now: () => number = Date.now,
    envelope?: CaliberEnvelope,
  ) {
    this.effective = nestEnvelope(cfg, envelope)
    this.patienceMs = patienceOf(envelope, MAX_PACE_MS)
    this.weights = envelope?.weights
    this.deferWhenCapped = envelope?.deferWhenCapped === true
  }

  private entry(scope: string): Entry {
    let e = this.entries.get(scope)
    if (!e) {
      e = {
        law: new YeahLaw(this.cfg.maxWindow),
        codel: new CoDel(this.cfg.targetLatencyMs, this.cfg.codelSigmaMultiple),
        lastRttMs: 0,
        pacedCount: 0,
        lossCount: 0,
        chargedTokens: 0,
      }
      this.entries.set(scope, e)
    }
    return e
  }

  private touchFlow(scope: string, flow: string, tin: Tin): FlowState {
    let flows = this.flows.get(scope)
    if (!flows) {
      flows = new Map()
      this.flows.set(scope, flows)
    }
    const existing = flows.get(flow)
    // The pending charge survives the touch: it is the estimate of a turn that
    // is still in flight, and the next call on the same flow is not a new turn.
    const state: FlowState = {
      tin,
      lastSeenMs: this.now(),
      pendingTokens: existing?.pendingTokens,
    }
    flows.set(flow, state)
    return state
  }

  /** Live flows for a scope; flows quiet past the TTL are forgotten. */
  private activeFlows(scope: string): [string, FlowState][] {
    const flows = this.flows.get(scope)
    if (!flows) return []
    const now = this.now()
    const active: [string, FlowState][] = []
    for (const entry of flows) {
      if (now - entry[1].lastSeenMs <= FLOW_TTL_MS) active.push(entry)
      else flows.delete(entry[0])
    }
    return active
  }

  /**
   * This flow's share of the sustainable rate and the burst allowance. The flow
   * is included explicitly rather than relied on from the active set: a share
   * map that happened to miss it used to fall back to the WHOLE pool, which is
   * the most permissive answer a safety path can give. Including it makes the
   * weight total always contain the flow, so its share is never the pool by
   * accident. Proved: BucketShare.shares_sum_le_pool.
   */
  private shareOf(scope: string, flow: string, tin: Tin): { sustainable: number; burst: number } {
    const flows = this.activeFlows(scope).map(([id, state]) => ({ id, tin: state.tin }))
    if (!flows.some((f) => f.id === flow)) flows.push({ id: flow, tin })
    const share = fairShare(flows, this.effective, this.weights).get(flow)
    return share ?? { sustainable: 0, burst: 0 }
  }

  private bucket(scope: string, flow: string, burst: number): Bucket {
    const key = `${scope}\u0000${flow}`
    let bucket = this.buckets.get(key)
    if (!bucket) {
      bucket = { tokens: burst, lastRefillMs: this.now() }
      this.buckets.set(key, bucket)
    }
    return bucket
  }

  /**
   * Charge a flow's bucket and report the resulting deficit.
   *
   * The bucket refills at the flow's share of the window's rate, capped at the
   * burst allowance, and the charge may take it below zero — that negative
   * balance IS the backpressure. The debt is floored at what the pace cap can
   * repay, so a burst cannot hold the flow at the cap forever.
   * Proved: BucketShare.charge_ge_floor, BucketShare.deficit_le_cap.
   */
  private drain(
    scope: string,
    flow: string,
    share: { sustainable: number; burst: number },
    costTokens: number,
  ): number {
    const e = this.entry(scope)
    // A share that floors to zero tokens per minute leaves the bucket unable to
    // refill and the deficit rule silent, so the flow would send without limit.
    // One token per minute is the floor: slow, still capped by MAX_PACE_MS, and
    // never zero. Proved in proofs/BucketShare.lean (effRate_pos).
    const rate = Math.max(1, e.law.rateFor(share.sustainable)) / 60_000
    const bucket = this.bucket(scope, flow, share.burst)
    const now = this.now()
    bucket.tokens = Math.min(share.burst, bucket.tokens + Math.max(0, now - bucket.lastRefillMs) * rate)
    bucket.lastRefillMs = now
    // The bucket's structural floor, exactly as `BucketShare.charge`
    // states it: the debt is floored at what the HARD cap can repay, not at what
    // the user's patience allows. Patience caps the WAIT; it must not silently
    // change how deep the bucket may go, or the proof would stop describing the
    // code and deferral could never fire.
    const debtFloor = -MAX_PACE_MS * rate
    bucket.tokens = Math.max(debtFloor, bucket.tokens - Math.max(0, costTokens))
    return bucket.tokens < 0 && rate > 0 ? Math.floor(-bucket.tokens / rate) : 0
  }

  /**
   * Delay this send. `costTokens` is the request's estimated size: it drains
   * the flow's bucket whether or not the tin is paced, because the provider
   * bills the request either way. The delay is the larger of the CoDel early
   * signal and the bucket deficit, capped so a deep deficit never sleeps for
   * long.
   */
  paceDelayMs(scope: string, tin: Tin, costTokens = 0, flow = ""): number {
    return this.pace(scope, tin, costTokens, flow).cappedMs
  }

  /**
   * Delay this send, and say whether it should go out at all.
   *
   * The uncapped delay is what the bucket and CoDel ask for; patience caps it.
   * Deferral is the other half of patience: when the uncapped delay exceeds
   * patience AND the user asked for deferral, the send does not happen.
   *
   * The law is narrow on purpose — deferral only ever removes a send that was
   * ALREADY being capped, so it cannot touch a send that fits inside patience.
   * Proved in `proofs/Settlement.lean`: `defer_preserves_fitting`,
   * `deferred_implies_capped`, `sent_delay_le_patience`, `defer_never_lengthens`.
   */
  pace(
    scope: string,
    tin: Tin,
    costTokens = 0,
    flow = "",
  ): { delayMs: number; cappedMs: number; deferred: boolean } {
    const e = this.entry(scope)
    const state = this.touchFlow(scope, flow, tin)
    const share = this.shareOf(scope, flow, tin)
    const cost = usableCount(costTokens)
    const deficit = this.drain(scope, flow, share, cost)
    e.chargedTokens += cost
    state.pendingTokens = (state.pendingTokens ?? 0) + cost
    if (tin === "interactive" && this.cfg.interactiveNeverPaced) {
      return { delayMs: 0, cappedMs: 0, deferred: false }
    }
    const codel = e.lastRttMs > 0 ? e.codel.paceDelayMs(e.lastRttMs) : 0
    const uncapped = Math.max(codel, deficit)
    const cappedMs = Math.min(this.patienceMs, uncapped)
    const deferred = this.deferWhenCapped && uncapped > this.patienceMs
    if (cappedMs > 0) e.pacedCount += 1
    return { delayMs: deferred ? 0 : cappedMs, cappedMs, deferred }
  }

  /**
   * Settle a turn against the provider's bill.
   *
   * The request estimate went in before the send; the bill comes back after
   * the response. The flow is charged the REST of the bill, so the turn ends
   * charged what the provider billed when the bill covers the estimate, and
   * the estimate itself (never refunded) when it does not — charged, in
   * short, max(estimate, billed). A settlement that arrives twice
   * finds nothing pending and charges nothing.
   * Proved: Settlement.turn_charge, Settlement.settle_none_eq.
   */
  settle(scope: string, flow: string, billedTokens: number): void {
    // A bill that is not a usable count is no report: the estimate stands
    // and the turn stays open for a report that is one.
    if (!Number.isFinite(billedTokens) || billedTokens < 0) return
    const e = this.entries.get(scope)
    const state = this.flows.get(scope)?.get(flow)
    if (!e || !state || state.pendingTokens === undefined) return
    const owed = Math.max(0, billedTokens - state.pendingTokens)
    state.pendingTokens = undefined
    if (owed <= 0) return
    const share = this.shareOf(scope, flow, state.tin)
    this.drain(scope, flow, share, owed)
    e.chargedTokens += owed
  }

  /**
   * Forgive one pace charge when its send fails.
   *
   * A failed attempt keeps nothing: at most `costTokens` comes off the
   * pending charge and the lifetime counter together, so `chargedTokens`
   * never goes negative (`charged >= pending` holds at every pace, and
   * both move by the same forgiven amount). Forgiving finds nothing
   * pending after a settle and charges nothing — a second settle still
   * finds nothing, exactly as before.
   *
   * Forgive releases the CHARGE, not the bucket deficit: failed sends
   * used the link, so future pacing stays conservative while the token
   * accounting is restored. Proved in
   * `proofs/Settlement.lean`: `forgive_full`, `forgive_none_eq`,
   * `forgive_le`, `forgive_exact`, `turn_charge`.
   */
  forgive(scope: string, flow: string, costTokens: number): void {
    const e = this.entries.get(scope)
    const state = this.flows.get(scope)?.get(flow)
    if (!e || !state || state.pendingTokens === undefined) return
    const forgiven = Math.min(usableCount(costTokens), state.pendingTokens)
    state.pendingTokens -= forgiven
    e.chargedTokens -= forgiven
  }

  observe(scope: string, rttMs: number): void {
    const e = this.entry(scope)
    e.lastRttMs = rttMs
    e.codel.observe(rttMs)
    e.law.onSample(rttMs)
  }

  onLoss(scope: string, kind: LossSignal): void {
    const e = this.entry(scope)
    e.lossCount += 1
    e.law.onLoss(kind)
  }

  windowOf(scope: string): number {
    return this.entry(scope).law.cwnd
  }

  stats(scope: string): CaliberStats | undefined {
    const e = this.entries.get(scope)
    if (!e) return undefined
    return {
      cwnd: e.law.cwnd,
      mode: e.law.mode,
      lastRttMs: e.lastRttMs,
      pacedCount: e.pacedCount,
      lossCount: e.lossCount,
      flowRatePerMin: e.law.rateFor(this.effective.sustainableTokensPerMin),
      chargedTokens: e.chargedTokens,
    }
  }

  scopes(): string[] {
    return [...this.entries.keys()]
  }
}
