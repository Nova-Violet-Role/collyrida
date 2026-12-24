/**
 * Parses a ReadableStream of SSE data, yielding raw JSON strings
 * from "data:" lines ("data: " preferred, one leading space
 * stripped when present). Skips "[DONE]" and non-data lines. A
 * final line without a trailing newline is flushed at EOF (RR-10).
 */
export declare function parseSSEStream(body: ReadableStream<Uint8Array>): AsyncIterable<string>;
//# sourceMappingURL=sse-parser.d.ts.map