/**
 * CoDel-inspired early signal (reference: CakeScheduler.cs COBALT AQM —
 * minimum sojourn tracking). Keep the true minimum round-trip time over a
 * sliding window of the last N samples; when the current RTT exceeds
 * (min + target), return a pacing delay proportional to the excess. The
 * point is to pace BEFORE the provider's queue overflows into a 429/503 —
 * never wait for the drop.
 */
export class CoDel {
  private readonly samples: number[] = []
  private min = Infinity

  constructor(
    private readonly targetMs: number,
    private readonly windowSamples = 32,
  ) {}

  observe(rttMs: number): void {
    this.samples.push(rttMs)
    if (this.samples.length > this.windowSamples) this.samples.shift()
    this.min = Math.min(...this.samples)
  }

  get minRttMs(): number {
    return Number.isFinite(this.min) ? this.min : 0
  }

  paceDelayMs(rttMs: number): number {
    const base = this.minRttMs
    if (base <= 0) return 0
    const excess = rttMs - base - this.targetMs
    if (excess <= 0) return 0
    return Math.min(10_000, Math.floor(excess))
  }
}
