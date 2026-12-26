// Searching by name: a title's, or someone in it.
import { CARD, type Card, SHOWN, toCard } from "./catalogue-repository.ts";

type Row = Parameters<typeof toCard>[0];
/** LIKE's own wildcards can't be in a searchable() text, so it needs no escaping. */
const starts = (q: string) => `${q}%`;

/** Titles with the words in their name: the exact name first, then names that start with them. */
export async function titlesNamed(db: D1Database, q: string, services: string[], now: Date, limit = 24): Promise<Card[]> {
	const { results } = await db.prepare(`SELECT ${CARD} FROM titles t WHERE (t.search LIKE ?3 OR t.search LIKE ?4) AND ${SHOWN}
		ORDER BY t.search = ?5 DESC, t.search LIKE ?3 DESC, t.rank LIMIT ?6`).bind(JSON.stringify(services), now.toISOString(), starts(q), `% ${q}%`, q, limit).all<Row>();
	return results.map(toCard);
}

/** The best-known person with the words in their name (on any service), or null. */
export async function personNamed(db: D1Database, q: string): Promise<{ name: string; search: string } | null> {
	return await db.prepare(`SELECT p.name, p.search FROM people p JOIN titles t ON t.id = p.title_id WHERE p.search LIKE ?1 OR p.search LIKE ?2
		GROUP BY p.search ORDER BY p.search = ?3 DESC, count(*) DESC, min(t.rank) LIMIT 1`).bind(starts(q), `% ${q}%`, q).first<{ name: string; search: string }>();
}

/** The ids of titles called exactly one of these (as searchable() makes them), with their names and years. */
export async function titlesCalled(db: D1Database, names: string[]): Promise<Array<{ id: string; search: string; year: number | null }>> {
	const { results } = await db.prepare("SELECT id, search, year FROM titles WHERE search IN (SELECT value FROM json_each(?)) ORDER BY rank").bind(JSON.stringify(names)).all<{ id: string; search: string; year: number | null }>();
	return results;
}

export async function titlesWith(db: D1Database, person: string, services: string[], now: Date, limit = 40): Promise<Card[]> {
	const { results } = await db.prepare(`SELECT ${CARD} FROM people p JOIN titles t ON t.id = p.title_id WHERE p.search = ?3 AND ${SHOWN} ORDER BY t.rank LIMIT ?4`)
		.bind(JSON.stringify(services), now.toISOString(), person, limit).all<Row>();
	return results.map(toCard);
}
