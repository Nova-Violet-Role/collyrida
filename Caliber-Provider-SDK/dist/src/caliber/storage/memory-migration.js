// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { slugOf } from "../memory/slug.js";
export async function migrateMemoryIds(backend, collection = "memories") {
    const records = await backend.read(collection);
    const existing = new Set(records.map((r) => r.id));
    const migrated = [];
    const collisions = [];
    const skipped = [];
    for (const record of records) {
        const name = record.name;
        if (typeof name !== "string") {
            skipped.push(record.id);
            continue;
        }
        const target = slugOf(name);
        if (record.id === target)
            continue;
        if (existing.has(target)) {
            collisions.push(record.id);
            continue;
        }
        await backend.write(collection, target, { ...record, id: target });
        await backend.delete(collection, record.id);
        existing.delete(record.id);
        existing.add(target);
        migrated.push(record.id);
    }
    return { migrated, collisions, skipped };
}
//# sourceMappingURL=memory-migration.js.map