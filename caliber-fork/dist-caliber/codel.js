/**
 * CoDel-inspired early signal (reference: CakeScheduler.cs COBALT AQM —
 * minimum sojourn tracking). Keep the true minimum round-trip time over a
 * sliding window of the last N samples; when the current RTT exceeds
 * (min + target), return a pacing delay proportional to the excess. The
 * point is to pace BEFORE the provider's queue overflows into a 429/503 —
 * never wait for the drop.
 */
export class CoDel {
    targetMs;
    windowSamples;
    samples = [];
    min = Infinity;
    constructor(targetMs, windowSamples = 32) {
        this.targetMs = targetMs;
        this.windowSamples = windowSamples;
    }
    /**
     * A reading the pace rule can use: a finite, strictly positive duration.
     *
     * `Math.min` is not defensive — one `NaN` poisons the whole window and one
     * negative reading drags the baseline below zero — and both silence the
     * pacing signal for as long as the window holds them. Refusing them here
     * keeps the last good baseline instead of losing the measurement.
     */
    static usable(rttMs) {
        return Number.isFinite(rttMs) && rttMs > 0;
    }
    observe(rttMs) {
        if (!CoDel.usable(rttMs))
            return;
        this.samples.push(rttMs);
        if (this.samples.length > this.windowSamples)
            this.samples.shift();
        this.min = Math.min(...this.samples);
    }
    get minRttMs() {
        return Number.isFinite(this.min) ? this.min : 0;
    }
    paceDelayMs(rttMs) {
        if (!CoDel.usable(rttMs))
            return 0;
        const base = this.minRttMs;
        if (base <= 0)
            return 0;
        const excess = rttMs - base - this.targetMs;
        if (excess <= 0)
            return 0;
        return Math.min(10_000, Math.floor(excess));
    }
}
//# sourceMappingURL=codel.js.map