import type { LLMStream, StreamEvent, Usage, FinishReason } from "./types.js";
export declare class DefaultLLMStream implements LLMStream {
    readonly usage: Promise<Usage>;
    readonly finishReason: Promise<FinishReason>;
    private resolveUsage;
    private resolveFinishReason;
    private readonly source;
    private consumed;
    constructor(source: AsyncIterable<StreamEvent>);
    [Symbol.asyncIterator](): AsyncIterator<StreamEvent>;
    private iterate;
}
//# sourceMappingURL=stream.d.ts.map