// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
/**
 * Welford's running mean and variance, in constant memory.
 *
 * The engine already knows the round-trip mean (EWMA, `yeah.ts`) and the
 * round-trip minimum (a 32-sample array recomputed with `Math.min` on every
 * observe, `codel.ts`). It has never known the variance, and variance is what
 * separates a real queue building from one noisy sample.
 *
 * The sequence is the reference's, exactly — `delta` before the mean update,
 * `delta2` after it, never reordered:
 *
 *     n++; delta = x - mean; mean += delta / n; delta2 = x - mean; m2 += delta * delta2
 *
 * Reference: `Complexdnscrypt/DnsEngine/WelfordAccumulator.cs`, whose comment
 * pins the order and names the sample form `sqrt(m2 / (n - 1))`, reported only
 * once `n >= 2` and zero before that.
 *
 * Proved in `proofs/CodelWelford.lean`: `wStep_m2_mono`,
 * `fold_m2_nonneg`, `variance_nonneg`, `m2_growth_nonneg`. The model is over the rationals because
 * the reference divides in real arithmetic; a truncating integer model would
 * prove a different function.
 */
export class Welford {
    n = 0;
    meanValue = 0;
    m2 = 0;
    /** Samples folded in so far. */
    get count() {
        return this.n;
    }
    /** The running mean. Zero before the first sample. */
    get mean() {
        return this.meanValue;
    }
    /** The sample variance `m2 / (n - 1)`; zero while fewer than two samples. */
    get variance() {
        if (this.n < 2)
            return 0;
        return this.m2 / (this.n - 1);
    }
    /** The sample standard deviation, the engine's "jitter". */
    get stdDev() {
        return Math.sqrt(this.variance);
    }
    add(value) {
        if (!Number.isFinite(value))
            return;
        this.n += 1;
        const delta = value - this.meanValue;
        this.meanValue += delta / this.n;
        const delta2 = value - this.meanValue;
        this.m2 += delta * delta2;
        if (this.m2 < 0)
            this.m2 = 0;
    }
    reset() {
        this.n = 0;
        this.meanValue = 0;
        this.m2 = 0;
    }
}
//# sourceMappingURL=welford.js.map