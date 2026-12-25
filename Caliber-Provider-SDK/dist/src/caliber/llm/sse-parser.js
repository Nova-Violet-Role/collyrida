// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// Generic SSE (Server-Sent Events) line parser — reusable across adapters
const DATA_PREFIX = "data:";
const DONE_MARKER = "[DONE]";
/**
 * Parses a ReadableStream of SSE data, yielding raw JSON strings
 * from "data:" lines ("data: " preferred, one leading space
 * stripped when present). Skips "[DONE]" and non-data lines. A
 * final line without a trailing newline is flushed at EOF (RR-10).
 */
export async function* parseSSEStream(body) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const takeLine = (line) => {
        if (!line.startsWith(DATA_PREFIX))
            return null;
        let rest = line.slice(DATA_PREFIX.length);
        if (rest.startsWith(" "))
            rest = rest.slice(1);
        const data = rest.trim();
        return data === DONE_MARKER ? null : data;
    };
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
                const data = takeLine(line);
                if (data !== null)
                    yield data;
            }
        }
        buffer += decoder.decode();
        const tail = takeLine(buffer);
        if (tail !== null)
            yield tail;
    }
    finally {
        try {
            await reader.cancel();
        }
        catch {
            // Stream already closed or errored; release is enough.
        }
        reader.releaseLock();
    }
}
//# sourceMappingURL=sse-parser.js.map