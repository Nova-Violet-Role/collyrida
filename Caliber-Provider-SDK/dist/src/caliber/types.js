// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
/**
 * Faithful constants from the reference YeAH controller
 * (DnsEngine/YeahController.cs, port of InviZible's Kotlin YeahController).
 */
export const YEAH = {
    MIN_WINDOW: 1,
    MAX_WINDOW: 16,
    EWMA_ALPHA: 0.125,
    FREE_THRESH: 1.05,
    COMPETE_THRESH: 1.25,
    FAILOVER_THRESH: 3.0,
    PHI: 8,
    Q_MAX_FRAC: 0.5,
    GAMMA: 1.0,
    EPSILON_SHIFT: 3,
    RHO: 16,
    STCP_AI: 8,
    FLOOR_LEAK: 1.02,
};
/**
 * Faithful tin weights/depths from the reference CAKE scheduler
 * (DnsEngine/CakeScheduler.cs): Critical=4/High=8/Normal=16 with
 * weights 100/50/12.
 */
export const TIN_WEIGHT = {
    interactive: 100,
    bulk: 50,
    probe: 12,
};
/** How many flows each class serves at once by default; beyond depth, the newest flows shed. */
export const TIN_MAX_DEPTH = {
    interactive: 4,
    bulk: 8,
    probe: 16,
};
/** The default fence, from the measured 604-token turn: 60 000/min sustained, 20 000 burst. */
export const DEFAULT_CALIBER_CONFIG = {
    sustainableTokensPerMin: 60_000,
    burstAllowanceTokens: 20_000,
    targetLatencyMs: 2_000,
    codelSigmaMultiple: 3,
    maxWindow: 16,
    toolSizing: false,
    interactiveNeverPaced: true,
};
/** Every configurable value with the derivation that earns it: measured, proved, or honestly unmeasured. */
export const TUNING_DERIVATION = {
    sustainableTokensPerMin: {
        source: "measured",
        note: "eval/README.md §3-4: the measured turn is 604 tokens (eval-billing.json); 60 000 tpm sustains one such turn per ~0.6 s and held time-to-first-byte to 2 863 ms while cost stayed within the model's own variance ($0.0001552 against unpaced $0.0001485). Proved floor: BucketShare.effRate_pos.",
    },
    burstAllowanceTokens: {
        source: "measured",
        note: "eval/README.md: one third of the 60 000 tpm budget, about 33 measured 604-token turns (20 000 / 604) of headroom before pacing engages. Proved ceiling: BucketShare.charge_le_burst, the bucket never holds more than the burst.",
    },
    targetLatencyMs: {
        source: "proved",
        note: "A cap, not a target: the target is clamp(3 * jitter, 50, this). CodelWelford.variance_nonneg proves the spread is always real; test/caliber-codel-target.test.ts measures a clean link at 50 ms and a noisy one wider, never past the cap.",
    },
    codelSigmaMultiple: {
        source: "proved",
        note: "How many sigmas of measured spread count as queueing: 3, the rule test/caliber-codel-target.test.ts proves, backed by CodelWelford.fold_m2_nonneg. This field was mis-wired as the old 32-sample interval, so production ran 32 sigmas while the test proved 3.",
    },
    maxWindow: {
        source: "proved",
        note: "The congestion family's lever: how far the window law may open. 16 is the reference's ceiling (YEAH.MAX_WINDOW). YeahWindow.run_inv keeps the window at or below the declared ceiling, YeahWindow.rateFor_le proves it never asks for more than the whole share, and YeahWindow.rateFor_mono proves a narrower window never offers a larger rate, so a preset can narrow it safely.",
    },
    toolSizing: {
        source: "unmeasured",
        note: "No measurement exists anywhere in the tree (only the config plumbing and service.ts sizingEnabled). It stays false precisely because nothing measured it; turning it on would be a guess.",
    },
    interactiveNeverPaced: {
        source: "proved",
        note: "Settlement.exempt_never_waits: an exempt send never waits, whatever the codel and the debt say (the charge still stands; only the wait is waived).",
    },
};
//# sourceMappingURL=types.js.map