// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { Welford } from "./welford.js";
/**
 * CoDel-inspired early signal (reference: CakeScheduler.cs COBALT AQM —
 * minimum sojourn tracking). Keep a floor under the round-trip time; when the
 * current RTT exceeds (floor + target), return a pacing delay proportional to
 * the excess. The point is to pace BEFORE the provider's queue overflows into a
 * 429/503 — never wait for the drop.
 *
 * Two statistics, and they are different statistics:
 *
 *   * the FLOOR is a true minimum with a leaky drift, the same pattern
 *     `yeah.ts` uses — it drops to a new low instantly and rises ×1.02 per
 *     reading to re-learn, so a link that gets faster is noticed and a link
 *     that gets slower is not mistaken for a new floor;
 *   * the SPREAD is Welford's sample standard deviation, which is what the
 *     target latency is derived from.
 *
 * The 32-sample array this replaced recomputed `Math.min` over every observe,
 * O(n) time and O(n) memory for a statistic that needs neither. Welford cannot
 * supply the minimum, so the array is gone and the floor is O(1).
 *
 * Proved in `proofs/CodelWelford.lean`: `fold_m2_nonneg`,
 * `variance_nonneg`, `floorStep_pos`, `paceDelay_le`.
 */
export class CoDel {
    targetMs;
    sigmaMultiple;
    minTargetMs;
    rtt = new Welford();
    floorMs = Infinity;
    /** How fast the floor re-learns upward, per reading. */
    static FLOOR_DRIFT = 1.02;
    constructor(targetMs, 
    /** How many sigmas of measured spread count as queueing rather than noise. */
    sigmaMultiple = 3, 
    /** The floor under the derived target, so a clean link still has one. */
    minTargetMs = 50) {
        this.targetMs = targetMs;
        this.sigmaMultiple = sigmaMultiple;
        this.minTargetMs = minTargetMs;
    }
    /**
     * A reading the pace rule can use: a finite, strictly positive duration.
     *
     * `Math.min` is not defensive — one `NaN` poisons the whole window and one
     * negative reading drags the baseline below zero — and both silence the
     * pacing signal. Refusing them here keeps the last good baseline.
     */
    static usable(rttMs) {
        return Number.isFinite(rttMs) && rttMs > 0;
    }
    observe(rttMs) {
        if (!CoDel.usable(rttMs))
            return;
        this.rtt.add(rttMs);
        if (!Number.isFinite(this.floorMs) || rttMs < this.floorMs) {
            this.floorMs = rttMs;
        }
        else {
            this.floorMs *= CoDel.FLOOR_DRIFT;
        }
    }
    get minRttMs() {
        return Number.isFinite(this.floorMs) ? this.floorMs : 0;
    }
    /** The measured spread: Welford's sample standard deviation. */
    get jitterMs() {
        return this.rtt.stdDev;
    }
    /**
     * The target latency, derived from the measured spread rather than typed.
     *
     * A noisy link needs a wider target before an excess counts as queueing; a
     * clean one does not. The rule is `clamp(sigmaMultiple * jitter, minTargetMs,
     * targetMs)` — three sigmas of measured spread, floored so a clean link still
     * has a target, and capped by the configured value so a pathological spread
     * cannot switch pacing off.
     *
     * That cap is the one place the old typed 2000 ms still appears, and it is a
     * ceiling now rather than a target: a clean link derives tens of milliseconds,
     * a noisy one climbs toward the cap.
     */
    get targetLatencyMs() {
        // Below two samples there is no spread to derive from, and the reference
        // itself reports no variance until then. The configured target stands.
        if (this.rtt.count < 2)
            return this.targetMs > 0 ? this.targetMs : this.minTargetMs;
        const floored = Math.max(this.minTargetMs, this.sigmaMultiple * this.jitterMs);
        return this.targetMs > 0 ? Math.min(floored, this.targetMs) : floored;
    }
    paceDelayMs(rttMs) {
        if (!CoDel.usable(rttMs))
            return 0;
        const base = this.minRttMs;
        if (base <= 0)
            return 0;
        const excess = rttMs - base - this.targetLatencyMs;
        if (excess <= 0)
            return 0;
        return Math.min(10_000, Math.floor(excess));
    }
}
//# sourceMappingURL=codel.js.map