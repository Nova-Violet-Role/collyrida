import { CoDel } from "./codel"
import { fairShare } from "./cake"
import { YeahLaw } from "./yeah"
import type { CaliberConfig, CaliberStats, LossSignal, Tin } from "./types"

interface Entry {
  readonly law: YeahLaw
  readonly codel: CoDel
  lastRttMs: number
  pacedCount: number
  lossCount: number
}

interface Bucket {
  tokens: number
  lastRefillMs: number
}

interface FlowState {
  readonly tin: Tin
  lastSeenMs: number
}

const MAX_PACE_MS = 10_000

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
 */
export class Governor {
  private readonly entries = new Map<string, Entry>()
  private readonly buckets = new Map<string, Bucket>()
  private readonly flows = new Map<string, Map<string, FlowState>>()

  constructor(
    private readonly cfg: CaliberConfig,
    private readonly now: () => number = Date.now,
  ) {}

  private entry(scope: string): Entry {
    let e = this.entries.get(scope)
    if (!e) {
      e = {
        law: new YeahLaw(),
        codel: new CoDel(this.cfg.targetLatencyMs, this.cfg.codelIntervalSamples),
        lastRttMs: 0,
        pacedCount: 0,
        lossCount: 0,
      }
      this.entries.set(scope, e)
    }
    return e
  }

  private touchFlow(scope: string, flow: string, tin: Tin): void {
    let flows = this.flows.get(scope)
    if (!flows) {
      flows = new Map()
      this.flows.set(scope, flows)
    }
    flows.set(flow, { tin, lastSeenMs: this.now() })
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
   * accident. Proved: CaliberGovernor.share_sum_le_pool.
   */
  private shareOf(scope: string, flow: string, tin: Tin): { sustainable: number; burst: number } {
    const flows = this.activeFlows(scope).map(([id, state]) => ({ id, tin: state.tin }))
    if (!flows.some((f) => f.id === flow)) flows.push({ id: flow, tin })
    const share = fairShare(flows, this.cfg).get(flow)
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
   * Delay this send. `costTokens` is the request's estimated size: it drains
   * the flow's bucket whether or not the tin is paced, because the provider
   * bills the request either way. The delay is the larger of the CoDel early
   * signal and the bucket deficit, capped so a deep deficit never sleeps for
   * long.
   */
  paceDelayMs(scope: string, tin: Tin, costTokens = 0, flow = ""): number {
    const e = this.entry(scope)
    this.touchFlow(scope, flow, tin)
    const share = this.shareOf(scope, flow, tin)
    // A share that floors to zero tokens per minute leaves the bucket unable to
    // refill and the deficit rule silent, so the flow would send without limit.
    // One token per minute is the floor: slow, still capped by MAX_PACE_MS, and
    // never zero. Proved in lean-cover/CaliberActuator.lean (effectiveRate_pos).
    const rate = Math.max(1, e.law.rateFor(share.sustainable)) / 60_000
    const bucket = this.bucket(scope, flow, share.burst)
    const now = this.now()
    bucket.tokens = Math.min(share.burst, bucket.tokens + Math.max(0, now - bucket.lastRefillMs) * rate)
    bucket.lastRefillMs = now
    // The negative balance IS the backpressure, but it must be bounded: a debt
    // the rate cannot repay is never repaid, so a burst would hold the flow at
    // the cap forever. Measured before this floor: a 20-request burst at a low
    // share never recovered in 1000 simulated minutes. The floor is exactly what
    // the cap can repay, which makes the state bound and the output bound agree.
    // Proved in lean-cover/CaliberGovernor.lean (recovery_bounded, deficit_le_cap).
    const debtFloor = -MAX_PACE_MS * rate
    bucket.tokens = Math.max(debtFloor, bucket.tokens - Math.max(0, costTokens))
    if (tin === "interactive" && this.cfg.interactiveNeverPaced) return 0
    const deficit = bucket.tokens < 0 && rate > 0 ? Math.floor(-bucket.tokens / rate) : 0
    const codel = e.lastRttMs > 0 ? e.codel.paceDelayMs(e.lastRttMs) : 0
    const delay = Math.min(MAX_PACE_MS, Math.max(codel, deficit))
    if (delay > 0) e.pacedCount += 1
    return delay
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
      flowRatePerMin: e.law.rateFor(this.cfg.sustainableTokensPerMin),
    }
  }

  scopes(): string[] {
    return [...this.entries.keys()]
  }
}
