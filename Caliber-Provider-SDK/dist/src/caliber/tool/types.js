// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
export function serializeToolContent(content) {
    if (typeof content === "string")
        return content;
    return content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");
}
//# sourceMappingURL=types.js.map