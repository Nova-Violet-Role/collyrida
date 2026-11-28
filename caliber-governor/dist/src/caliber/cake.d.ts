import type { CaliberConfig, Tin } from "./types";
export interface Flow {
    readonly id: string;
    readonly tin: Tin;
}
export interface FlowShare {
    readonly sustainable: number;
    readonly burst: number;
}
/**
 * CAKE-style fair share (reference: CakeScheduler.cs): the sustainable rate
 * and the burst allowance are split across flows by tin weight (100/50/12).
 * Interactive flows get the largest share; probe flows the smallest.
 */
export declare function fairShare(flows: readonly Flow[], cfg: CaliberConfig): Map<string, FlowShare>;
/**
 * SFQ stride / virtual-time scheduler (reference: CakeScheduler.cs STRIDE
 * logic): each tin carries a pass value; the tin with the smallest pass is
 * served next, then its pass advances by STRIDE_UNIT / weight. Deterministic
 * and unit-testable.
 */
export declare class StrideScheduler {
    private readonly unit;
    private pass;
    private vtime;
    constructor(unit?: number);
    next(tins: readonly {
        tin: Tin;
        count: number;
    }[]): Tin | null;
    get virtualTime(): number;
    passOf(tin: Tin): number;
}
//# sourceMappingURL=cake.d.ts.map