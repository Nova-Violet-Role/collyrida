import type { StreamEvent } from "../llm/types.js";
export declare class AnthropicStreamParser {
    parse(body: ReadableStream<Uint8Array>): AsyncIterable<StreamEvent>;
}
//# sourceMappingURL=anthropic-stream-parser.d.ts.map