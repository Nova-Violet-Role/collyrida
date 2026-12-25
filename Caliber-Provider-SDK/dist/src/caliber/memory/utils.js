// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// Shared constants and utilities for memory store adapters.
import { randomUUID } from "node:crypto";
// ─── Constants ───────────────────────────────────────────────
const ID_LENGTH = 16;
/** Default maximum results returned by search. */
export const DEFAULT_MEMORY_MAX_RESULTS = 50;
/** Default relevance threshold for search (0 = return all scored entries). */
export const DEFAULT_MEMORY_THRESHOLD = 0;
// ─── Helpers ─────────────────────────────────────────────────
/** Generate a short random memory ID. */
export function generateMemoryId() {
    return randomUUID().slice(0, ID_LENGTH);
}
//# sourceMappingURL=utils.js.map