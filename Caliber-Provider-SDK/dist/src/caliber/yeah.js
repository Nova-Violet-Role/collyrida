// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { YEAH } from "./types";
const fresh = () => ({
    cwnd: YEAH.MIN_WINDOW,
    mode: "slow-start",
    slowStart: true,
    baseRttMs: 0,
    rttBaseFloorMs: 0,
    qPackets: 0,
    renoCount: 0,
    fastMode: false,
    cwndCnt: 0,
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/**
 * Faithful port of the canonical YeAH brain (DnsEngine/YeahController.cs,
 * ApplyCanonical + ApplyTimeoutPenaltyLocked + ApplyFailoverPenalty).
 *
 * The window cwnd is a small integer 1..16 — a flow multiplier, never an
 * output cap. The model's max output tokens and effort are untouched by this
 * law; the window only scales how much of the fair-share rate a session may
 * flow.
 *
 * Key mechanics:
 * - Leaky-bucket true-min RTT floor (drifts up ×1.02 to re-learn).
 * - Q = (rtt − floor)·(cwnd/rtt) backlog estimate; qThreshold = cwnd·0.5.
 * - Slow start doubles on free/fast samples, halves on first competition.
 * - Fast path (q < threshold && l < 1/PHI): STCP additive +1 every
 *   min(cwnd, 8) samples.
 * - Precautionary decongestion sheds min(q/GAMMA, cwnd>>3) BEFORE any loss.
 * - Loss: renoCount > RHO(16) → full halve; else gentle clamp of cwnd to
 *   the current backlog between cwnd/2 and cwnd.
 * - Failover: hard reset to MIN and re-learn.
 */
export class YeahLaw {
    maxWindow;
    s = fresh();
    constructor(maxWindow = YEAH.MAX_WINDOW) {
        this.maxWindow = maxWindow;
    }
    get state() {
        return this.s;
    }
    get cwnd() {
        return this.s.cwnd;
    }
    get mode() {
        return this.s.mode;
    }
    get qPackets() {
        return this.s.qPackets;
    }
    get renoCount() {
        return this.s.renoCount;
    }
    get rttBaseFloorMs() {
        return this.s.rttBaseFloorMs;
    }
    onSample(rttMs) {
        if (!Number.isFinite(rttMs) || rttMs <= 0)
            return;
        const s = this.s;
        if (s.rttBaseFloorMs <= 0) {
            this.s = { ...fresh(), baseRttMs: rttMs, rttBaseFloorMs: rttMs };
            return;
        }
        const floor = Math.min(rttMs, s.rttBaseFloorMs * YEAH.FLOOR_LEAK);
        const base = (1 - YEAH.EWMA_ALPHA) * s.baseRttMs + YEAH.EWMA_ALPHA * rttMs;
        const delay = Math.max(0, rttMs - floor);
        const l = delay / floor;
        const q = delay * (s.cwnd / rttMs);
        const qThreshold = s.cwnd * YEAH.Q_MAX_FRAC;
        const fast = q < qThreshold && l < 1 / YEAH.PHI;
        if (s.slowStart) {
            if (fast) {
                this.s = {
                    ...s,
                    cwnd: Math.min(s.cwnd * 2, this.maxWindow),
                    mode: "slow-start",
                    renoCount: 0,
                    baseRttMs: base,
                    rttBaseFloorMs: floor,
                    qPackets: q,
                    fastMode: true,
                };
            }
            else {
                this.s = {
                    ...s,
                    slowStart: false,
                    cwnd: Math.max(Math.floor(s.cwnd / 2), YEAH.MIN_WINDOW),
                    mode: "competing",
                    renoCount: s.renoCount + 1,
                    baseRttMs: base,
                    rttBaseFloorMs: floor,
                    qPackets: q,
                    fastMode: false,
                };
            }
            return;
        }
        if (fast) {
            const period = Math.min(Math.max(s.cwnd, 1), YEAH.STCP_AI);
            const cwndCnt = s.cwndCnt + 1;
            const grown = cwndCnt >= period;
            this.s = {
                ...s,
                fastMode: true,
                renoCount: 0,
                cwndCnt: grown ? 0 : cwndCnt,
                cwnd: grown ? Math.min(s.cwnd + 1, this.maxWindow) : s.cwnd,
                mode: "yeah",
                baseRttMs: base,
                rttBaseFloorMs: floor,
                qPackets: q,
            };
            return;
        }
        if (q > qThreshold) {
            // `cwnd >> 3` is zero for every window under 8, so a raw shift let the
            // branch spend a congestion signal and remove nothing. The window is a
            // 1..16 multiplier here, not the reference's packet count, so the shed is
            // floored at one unit: it always bites, and above 8 it is exactly
            // cwnd/8. Proved in lean-cover/CaliberActuator.lean (shed_fixed_pos,
            // shed_fixed_eq_of_le).
            const shed = Math.max(1, Math.min(q / YEAH.GAMMA, s.cwnd >> YEAH.EPSILON_SHIFT));
            this.s = {
                ...s,
                fastMode: false,
                renoCount: s.renoCount + 1,
                cwnd: Math.max(s.cwnd - shed, YEAH.MIN_WINDOW),
                mode: "competing",
                baseRttMs: base,
                rttBaseFloorMs: floor,
                qPackets: q,
            };
            return;
        }
        this.s = {
            ...s,
            fastMode: false,
            cwnd: Math.min(s.cwnd + 1, this.maxWindow),
            mode: s.mode === "competing" ? "recovery" : "yeah",
            baseRttMs: base,
            rttBaseFloorMs: floor,
            qPackets: q,
        };
    }
    /** Timeout/rate-limit penalty (ApplyTimeoutPenaltyLocked, canonical). */
    onLoss(_kind) {
        const s = this.s;
        let cwnd;
        if (s.renoCount > YEAH.RHO) {
            cwnd = Math.max(Math.floor(s.cwnd / 2), YEAH.MIN_WINDOW);
        }
        else {
            const lo = Math.max(s.cwnd >> 1, YEAH.MIN_WINDOW);
            const hi = Math.max(s.cwnd, YEAH.MIN_WINDOW);
            cwnd = clamp(Math.floor(s.qPackets), lo, hi);
        }
        this.s = {
            ...s,
            cwnd,
            renoCount: 0,
            fastMode: false,
            cwndCnt: 0,
            mode: "competing",
        };
    }
    /** Hard failover (ApplyFailoverPenalty, canonical): collapse and re-learn. */
    onFailover() {
        this.s = fresh();
    }
    /**
     * Map the window to a token rate: cwnd = MAX_WINDOW gives the full
     * fair-share sustainable rate; cwnd = 1 gives 1/16 of it. This is the
     * only place the window touches a rate — it never touches output caps.
     */
    rateFor(fairShareSustainable) {
        return Math.floor((fairShareSustainable * this.s.cwnd) / YEAH.MAX_WINDOW);
    }
}
//# sourceMappingURL=yeah.js.map