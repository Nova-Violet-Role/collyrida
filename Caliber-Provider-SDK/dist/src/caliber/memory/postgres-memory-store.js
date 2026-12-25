// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
// PostgreSQL memory store — production-ready, works with any Postgres-compatible DB
import { wrapError } from "../errors.js";
import { generateMemoryId } from "./utils.js";
import { searchMemories } from "./search.js";
const DEFAULT_TABLE = "memories";
const DEFAULT_SCHEMA = "public";
const ID_COLUMN_LENGTH = 16;
const TYPE_COLUMN_LENGTH = 32;
const NAME_COLUMN_LENGTH = 255;
export class PostgresMemoryStore {
    client;
    table;
    rawTableName;
    autoMigrate;
    migrated = false;
    constructor(config) {
        this.client = config.client;
        const schema = config.schema ?? DEFAULT_SCHEMA;
        const table = config.tableName ?? DEFAULT_TABLE;
        this.rawTableName = table;
        this.table = `"${schema}"."${table}"`;
        this.autoMigrate = config.autoMigrate ?? true;
    }
    async save(entry) {
        await this.ensureTable();
        const now = Date.now();
        const id = generateMemoryId();
        try {
            await this.client.query(`INSERT INTO ${this.table} (id, type, name, content, metadata, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`, [
                id,
                entry.type,
                entry.name,
                entry.content,
                entry.metadata ? JSON.stringify(entry.metadata) : null,
                now,
                now,
            ]);
        }
        catch (err) {
            throw wrapError("Failed to save memory entry", err);
        }
        return { ...entry, id, createdAt: now, updatedAt: now };
    }
    async search(query, options) {
        const entries = await this.getAll(options);
        return searchMemories(entries, query, options);
    }
    async delete(id) {
        await this.ensureTable();
        try {
            await this.client.query(`DELETE FROM ${this.table} WHERE id = $1`, [id]);
        }
        catch (err) {
            throw wrapError(`Failed to delete memory entry "${id}"`, err);
        }
    }
    async getAll(filter) {
        await this.ensureTable();
        let sql = `SELECT id, type, name, content, metadata, created_at, updated_at FROM ${this.table}`;
        const values = [];
        if (filter?.types?.length) {
            sql += ` WHERE type = ANY($1)`;
            values.push(filter.types);
        }
        sql += ` ORDER BY created_at DESC`;
        try {
            const result = await this.client.query(sql, values);
            return result.rows.map((row) => this.fromRow(row));
        }
        catch (err) {
            throw wrapError("Failed to query memory entries", err);
        }
    }
    fromRow(row) {
        let metadata;
        if (row.metadata) {
            if (typeof row.metadata === "string") {
                try {
                    metadata = JSON.parse(row.metadata);
                }
                catch {
                    metadata = {};
                }
            }
            else {
                metadata = row.metadata;
            }
        }
        return {
            id: row.id,
            type: row.type,
            name: row.name,
            content: row.content,
            createdAt: Number(row.created_at),
            updatedAt: Number(row.updated_at),
            ...(metadata ? { metadata } : {}),
        };
    }
    async ensureTable() {
        if (!this.autoMigrate || this.migrated)
            return;
        try {
            await this.client.query(`
        CREATE TABLE IF NOT EXISTS ${this.table} (
          id VARCHAR(${ID_COLUMN_LENGTH}) PRIMARY KEY,
          type VARCHAR(${TYPE_COLUMN_LENGTH}) NOT NULL,
          name VARCHAR(${NAME_COLUMN_LENGTH}) NOT NULL,
          content TEXT NOT NULL,
          metadata JSONB,
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL
        )
      `);
            const sanitizedTable = this.rawTableName.replace(/[^a-zA-Z0-9_]/g, "_");
            const indexName = `idx_${sanitizedTable}_type`;
            await this.client.query(`
        CREATE INDEX IF NOT EXISTS ${indexName} ON ${this.table} (type)
      `);
            this.migrated = true;
        }
        catch (err) {
            throw wrapError("Failed to migrate memory table", err);
        }
    }
}
//# sourceMappingURL=postgres-memory-store.js.map