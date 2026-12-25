import type { StreamEvent } from "../llm/types.ts";
export declare class OpenAIStreamParser {
    parse(body: ReadableStream<Uint8Array>): AsyncIterable<StreamEvent>;
    private processChunkDelta;
}
//# sourceMappingURL=openai-stream-parser.d.ts.map