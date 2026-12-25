import type { UserContent } from "../llm/types.ts";
import type { LoopConfig, LoopResult, RunOptions, RunnableLoop } from "./types.ts";
export declare class AgenticLoop implements RunnableLoop {
    private readonly config;
    private initialized;
    constructor(config: LoopConfig);
    run(input: UserContent, sessionId: string, options?: RunOptions): Promise<LoopResult>;
    private initialize;
    private finalize;
    private runPlanMode;
    private runIterations;
    private phaseTransition;
    private emit;
    private compactAndPruneIfNeeded;
}
//# sourceMappingURL=loop.d.ts.map