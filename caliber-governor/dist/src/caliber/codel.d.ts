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
    observe(rttMs: number): void;
    get minRttMs(): number;
    paceDelayMs(rttMs: number): number;
}
//# sourceMappingURL=codel.d.ts.map