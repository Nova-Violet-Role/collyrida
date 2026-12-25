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
export declare class CoDel {
    private readonly targetMs;
    /** How many sigmas of measured spread count as queueing rather than noise. */
    private readonly sigmaMultiple;
    /** The floor under the derived target, so a clean link still has one. */
    private readonly minTargetMs;
    private readonly rtt;
    private floorMs;
    /** How fast the floor re-learns upward, per reading. */
    private static readonly FLOOR_DRIFT;
    constructor(targetMs: number, 
    /** How many sigmas of measured spread count as queueing rather than noise. */
    sigmaMultiple?: number, 
    /** The floor under the derived target, so a clean link still has one. */
    minTargetMs?: number);
    /**
     * A reading the pace rule can use: a finite, strictly positive duration.
     *
     * `Math.min` is not defensive — one `NaN` poisons the whole window and one
     * negative reading drags the baseline below zero — and both silence the
     * pacing signal. Refusing them here keeps the last good baseline.
     */
    private static usable;
    observe(rttMs: number): void;
    get minRttMs(): number;
    /** The measured spread: Welford's sample standard deviation. */
    get jitterMs(): number;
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
    get targetLatencyMs(): number;
    paceDelayMs(rttMs: number): number;
}
//# sourceMappingURL=codel.d.ts.map