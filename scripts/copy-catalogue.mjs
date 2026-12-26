// Copies the live catalogue into .data/catalogue.sqlite (git-ignored), for scripts/find-eval.mjs. It only reads.
//   node --no-warnings scripts/copy-catalogue.mjs
import { rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { cf } from "./cf.mjs";
import { migrate } from "../tests/helpers/d1-sqlite.ts";

const LIVE_D1 = "f0343e03-9dd0-4941-99af-81db42512f4c", FILE = ".data/catalogue.sqlite", AT_ONCE = 6;
/** Each table with its key, which pages go in the order of, and how many rows a page has. */
const TABLES = { titles: ["id", 1500], offers: ["title_id, service", 8000], title_genres: ["genre, title_id", 15_000], people: ["title_id, search", 10_000], like_lists: ["title_id", 500] };

const query = async (sql) => (await cf(["d1", "query", LIVE_D1, "--sql", sql]))[0].results;
const [counts] = await query(`SELECT ${Object.keys(TABLES).map((t) => `(SELECT count(*) FROM ${t}) AS ${t}`).join(", ")}`);
const pages = Object.entries(TABLES).flatMap(([table, [order, size]]) => Array.from({ length: Math.ceil(counts[table] / size) }, (_, i) => ({ table, sql: `SELECT * FROM ${table} ORDER BY ${order} LIMIT ${size} OFFSET ${i * size}` })));
const got = Object.fromEntries(Object.keys(TABLES).map((t) => [t, []]));
await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let p = pages.shift(); p; p = pages.shift()) got[p.table].push(...await query(p.sql)); }));

rmSync(FILE, { force: true });
const db = new DatabaseSync(FILE);
migrate(db);
db.exec("BEGIN");
for (const [table, rows] of Object.entries(got)) {
	if (!rows.length) continue;
	const columns = Object.keys(rows[0]), insert = db.prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`);
	for (const r of rows) insert.run(...columns.map((c) => r[c]));
}
db.exec("COMMIT");
console.log(`copy-catalogue: ${Object.entries(got).map(([t, r]) => `${r.length} ${t}`).join(", ")}`);
