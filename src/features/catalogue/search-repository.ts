// Searching by name: a title's, or someone in it.
import { searchable } from "../../shared/words.ts";
import { CARD, type Card, SHOWN, toCard } from "./catalogue-repository.ts";

type Row = Parameters<typeof toCard>[0];
/** Text matches without LIKE: D1 refuses a pattern over 50 bytes, and names and questions can be longer. */
const startsWith = (column: string, param: string) => `substr(${column}, 1, length(${param})) = ${param}`;
/** The words start at the beginning of one in the column. */
const hasWords = (column: string, param: string) => `instr(' ' || ${column}, ' ' || ${param}) > 0`;

/** Titles with the words in their name: the exact name first, then names that start with them. */
export async function titlesNamed(db: D1Database, q: string, services: string[], now: Date, limit = 24): Promise<Card[]> {
	const { results } = await db.prepare(`SELECT ${CARD} FROM titles t WHERE ${hasWords("t.search", "?3")} AND ${SHOWN}
		ORDER BY t.search = ?3 DESC, ${startsWith("t.search", "?3")} DESC, t.rank LIMIT ?4`).bind(JSON.stringify(services), now.toISOString(), q, limit).all<Row>();
	return results.map(toCard);
}

/** The best-known person with the words in their name (on any service), or null. */
export async function personNamed(db: D1Database, q: string): Promise<{ name: string; search: string } | null> {
	return await db.prepare(`SELECT p.name, p.search FROM people p JOIN titles t ON t.id = p.title_id WHERE ${hasWords("p.search", "?1")}
		GROUP BY p.search ORDER BY p.search = ?1 DESC, count(*) DESC, min(t.rank) LIMIT 1`).bind(q).first<{ name: string; search: string }>();
}

/** The ids of titles called exactly one of these (as searchable() makes them), with their names and years. */
export async function titlesCalled(db: D1Database, names: string[]): Promise<Array<{ id: string; search: string; year: number | null }>> {
	const { results } = await db.prepare("SELECT id, search, year FROM titles WHERE search IN (SELECT value FROM json_each(?)) ORDER BY rank").bind(JSON.stringify(names)).all<{ id: string; search: string; year: number | null }>();
	return results;
}

const withoutNumber = (name: string) => name.replace(/ (\d{1,2}|ii|iii|iv|v|vi|part .*)$/, "");
/** What a title's series is called: its name without the number, and the part before a subtitle ("Mission: Impossible -
 * Fallout") or before "and the" ("Harry Potter and the Goblet of Fire"). */
export function seriesNames(name: string): string[] {
	const first = name.match(/^(.{4,}?)(?::\s| [-–] )/)?.[1] ?? name.match(/^(\S+ \S.*?) and the /i)?.[1];
	return [...new Set([name, ...(first ? [first] : [])].map((n) => withoutNumber(searchable(n))).filter(Boolean))];
}

/** The ids of the others in a title's series, oldest first: names that start the same way, with someone in common (so
 * "Up" doesn't bring "Up in the Air"). */
export async function seriesOf(db: D1Database, id: string, name: string): Promise<string[]> {
	const [own = "", first = own] = seriesNames(name);
	const { results } = await db.prepare(`SELECT t.id FROM titles t WHERE t.id <> ?1 AND ((t.search IN (?2, ?4) AND t.search <> ?3) OR ${startsWith("t.search", "?2 || ' '")} OR ${startsWith("t.search", "?4 || ' '")})
		AND EXISTS (SELECT 1 FROM people p JOIN people q ON q.search = p.search WHERE p.title_id = t.id AND q.title_id = ?1) ORDER BY t.year LIMIT 12`).bind(id, own, searchable(name), first).all<{ id: string }>();
	return results.map((r) => r.id);
}

/** The ids of titles that share people with this one, and how many. */
export async function sharingPeople(db: D1Database, id: string): Promise<Map<string, number>> {
	const { results } = await db.prepare(`SELECT p.title_id AS id, count(*) AS n FROM people q JOIN people p ON p.search = q.search WHERE q.title_id = ?1 AND p.title_id <> ?1
		GROUP BY p.title_id ORDER BY n DESC LIMIT 80`).bind(id).all<{ id: string; n: number }>();
	return new Map(results.map((r) => [r.id, r.n]));
}

export async function titlesWith(db: D1Database, person: string, services: string[], now: Date, limit = 40): Promise<Card[]> {
	const { results } = await db.prepare(`SELECT ${CARD} FROM people p JOIN titles t ON t.id = p.title_id WHERE p.search = ?3 AND ${SHOWN} ORDER BY t.rank LIMIT ?4`)
		.bind(JSON.stringify(services), now.toISOString(), person, limit).all<Row>();
	return results.map(toCard);
}
