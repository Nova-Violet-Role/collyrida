import { TIN_WEIGHT } from "./types";
/**
 * CAKE-style fair share (reference: CakeScheduler.cs): the sustainable rate
 * and the burst allowance are split across flows by tin weight (100/50/12).
 * Interactive flows get the largest share; probe flows the smallest.
 */
export function fairShare(flows, cfg) {
    const out = new Map();
    if (flows.length === 0)
        return out;
    const total = flows.reduce((sum, f) => sum + TIN_WEIGHT[f.tin], 0);
    for (const f of flows) {
        const w = TIN_WEIGHT[f.tin] / total;
        out.set(f.id, {
            sustainable: Math.floor(cfg.sustainableTokensPerMin * w),
            burst: Math.floor(cfg.burstAllowanceTokens * w),
        });
    }
    return out;
}
/**
 * SFQ stride / virtual-time scheduler (reference: CakeScheduler.cs STRIDE
 * logic): each tin carries a pass value; the tin with the smallest pass is
 * served next, then its pass advances by STRIDE_UNIT / weight. Deterministic
 * and unit-testable.
 */
export class StrideScheduler {
    unit;
    pass = { interactive: 0, bulk: 0, probe: 0 };
    vtime = 0;
    constructor(unit = 1_000_000) {
        this.unit = unit;
    }
    next(tins) {
        const eligible = tins.filter((t) => t.count > 0);
        if (eligible.length === 0)
            return null;
        const winner = eligible.reduce((a, b) => (this.pass[a.tin] <= this.pass[b.tin] ? a : b));
        this.vtime = Math.max(this.vtime, this.pass[winner.tin]);
        this.pass[winner.tin] += Math.floor(this.unit / TIN_WEIGHT[winner.tin]);
        return winner.tin;
    }
    get virtualTime() {
        return this.vtime;
    }
    passOf(tin) {
        return this.pass[tin];
    }
}
//# sourceMappingURL=cake.js.map