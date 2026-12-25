// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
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