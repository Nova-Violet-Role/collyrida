/**
 * CoDel-inspired early signal (reference: CakeScheduler.cs COBALT AQM —
 * minimum sojourn tracking). Keep the true minimum round-trip time over a
 * sliding window of the last N samples; when the current RTT exceeds
 * (min + target), return a pacing delay proportional to the excess. The
 * point is to pace BEFORE the provider's queue overflows into a 429/503 —
 * never wait for the drop.
 */
export declare class CoDel {
    private readonly targetMs;
    private readonly windowSamples;
    private readonly samples;
    private min;
    constructor(targetMs: number, windowSamples?: number);
    /**
     * A reading the pace rule can use: a finite, strictly positive duration.
     *
     * `Math.min` is not defensive — one `NaN` poisons the whole window and one
     * negative reading drags the baseline below zero — and both silence the
     * pacing signal for as long as the window holds them. Refusing them here
     * keeps the last good baseline instead of losing the measurement.
     */
    private static usable;
    observe(rttMs: number): void;
    get minRttMs(): number;
    paceDelayMs(rttMs: number): number;
}
//# sourceMappingURL=codel.d.ts.map