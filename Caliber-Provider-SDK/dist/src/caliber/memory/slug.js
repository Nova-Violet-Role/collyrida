// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// Deterministic memory-name-to-id transform shared by the memory tools.
export function slugOf(name) {
    return name.toLowerCase().replace(/\s+/g, "-");
}
//# sourceMappingURL=slug.js.map