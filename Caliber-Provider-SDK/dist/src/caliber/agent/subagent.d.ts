import type { SubagentConfig, SubagentResult, SubagentRunner } from "./types.ts";
import type { RunnableLoop } from "../loop/types.ts";
export type LoopFactory = (config: SubagentConfig) => RunnableLoop;
export declare class DefaultSubagentRunner implements SubagentRunner {
    private readonly createLoop;
    constructor(createLoop: LoopFactory);
    spawn(config: SubagentConfig): Promise<SubagentResult>;
    spawnParallel(configs: readonly SubagentConfig[]): Promise<SubagentResult[]>;
    private toSubagentResult;
}
//# sourceMappingURL=subagent.d.ts.map