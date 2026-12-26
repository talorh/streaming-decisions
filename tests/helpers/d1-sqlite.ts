import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

type Params = SQLInputValue[];

class Statement {
	private readonly db: DatabaseSync;
	private readonly sql: string;
	private readonly params: Params;
	constructor(db: DatabaseSync, sql: string, params: Params = []) {
		this.db = db;
		this.sql = sql;
		this.params = params;
	}
	/** Like D1, at most 100 bound values a statement (SQLite on its own allows thousands). */
	bind(...params: Params) {
		if (params.length > 100) throw new Error("D1_ERROR: too many SQL variables (D1 allows 100 a statement)");
		// D1 also allows a LIKE pattern only 50 bytes.
		if (/\bLIKE\b/i.test(this.sql) && params.some((p) => typeof p === "string" && p.includes("%") && Buffer.byteLength(p) > 50)) throw new Error("D1_ERROR: LIKE or GLOB pattern too complex: SQLITE_ERROR");
		return new Statement(this.db, this.sql, params);
	}
	async first<T>(column?: string): Promise<T | null> {
		const row = this.db.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined;
		if (!row) return null;
		return (column ? row[column] : row) as T;
	}
	async all<T>() {
		return { results: this.db.prepare(this.sql).all(...this.params) as T[], success: true, meta: {} };
	}
	/** Like D1, rows come back from run() and batch() too (a SELECT, or a write with RETURNING). */
	async run() { return this.runNow(); }
	runNow() {
		if (/^\s*SELECT\b|\bRETURNING\b/i.test(this.sql)) {
			const results = this.db.prepare(this.sql).all(...this.params);
			const meta = this.db.prepare("SELECT changes() AS changes, last_insert_rowid() AS id").get() as { changes: number; id: number };
			return { results, success: true, meta: { changes: Number(meta.changes), last_row_id: Number(meta.id) } };
		}
		const r = this.db.prepare(this.sql).run(...this.params);
		return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
	}
}

class SqliteD1 {
	private readonly db: DatabaseSync;
	constructor(db: DatabaseSync) { this.db = db; }
	prepare(sql: string) { return new Statement(this.db, sql); }
	/** One transaction, run without yielding, so requests that overlap can't start a second one inside it (D1 runs a
	 * batch as one, with nothing else in between). */
	async batch(statements: Statement[]) {
		this.db.exec("BEGIN");
		try {
			const out = [];
			for (const s of statements) out.push(s.runNow());
			this.db.exec("COMMIT");
			return out;
		} catch (err) {
			this.db.exec("ROLLBACK");
			throw err;
		}
	}
}

/** Every migration (including the seed) applied, each file in a transaction, as D1 does. */
export function migrate(db: DatabaseSync): void {
	for (const file of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
		db.exec("BEGIN");
		db.exec(readFileSync(`migrations/${file}`, "utf8"));
		db.exec("COMMIT");
	}
}

/** Like D1, over any SQLite database. */
export const asD1 = (db: DatabaseSync): D1Database => new SqliteD1(db) as unknown as D1Database;

export function createTestDb(): D1Database {
	const db = new DatabaseSync(":memory:");
	db.exec("PRAGMA foreign_keys = ON");
	migrate(db);
	return asD1(db);
}
