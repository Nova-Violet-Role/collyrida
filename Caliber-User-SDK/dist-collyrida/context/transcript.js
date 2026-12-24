export function buildTranscript(messages) {
    return messages
        .map((m) => {
        if (m.role === "assistant") {
            const text = m.content
                .filter((p) => p.type === "text")
                .map((p) => p.text)
                .join("");
            return `Assistant: ${text}`;
        }
        return `${m.role}: ${m.content}`;
    })
        .join("\n");
}
//# sourceMappingURL=transcript.js.map