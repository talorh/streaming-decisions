// One title: its page, and its turn to go into the search index.
import { notFound } from "../../app/errors.ts";
import { FOR_KIDS, type Kind } from "./catalogue-repository.ts";

export interface Offered { service: string; link: string; expiresAt: string | null }
export interface Title {
	id: string; kind: Kind; name: string; year: number | null; overview: string; runtime: number | null; seasons: number | null; rating: number | null;
	genres: string[]; forKids: boolean; cast: string[]; directors: string[]; offers: Offered[]; poster: string | null; tall: string | null; wide: string | null;
}
interface Row {
	id: string; kind: Kind; name: string; year: number | null; overview: string; runtime: number | null; seasons: number | null; rating: number | null;
	genres: string; for_kids: number; cast_names: string; directors: string; poster_url: string | null; tall_url: string | null; wide_url: string | null;
}

export async function requireTitle(db: D1Database, id: string, now: Date): Promise<Title> {
	const [found, offers] = await Promise.all([
		db.prepare(`SELECT id, kind, name, year, overview, runtime, seasons, rating, genres, ${FOR_KIDS} AS for_kids, cast_names, directors, poster_url, tall_url, wide_url FROM titles t WHERE id = ?`).bind(id).first<Row>(),
		db.prepare("SELECT service, link, expires_at FROM offers WHERE title_id = ? AND (expires_at IS NULL OR expires_at > ?)").bind(id, now.toISOString()).all<{ service: string; link: string; expires_at: string | null }>(),
	]);
	if (!found) throw notFound("Title");
	return {
		id: found.id, kind: found.kind, name: found.name, year: found.year, overview: found.overview, runtime: found.runtime, seasons: found.seasons, rating: found.rating,
		genres: JSON.parse(found.genres) as string[], forKids: found.for_kids === 1, cast: JSON.parse(found.cast_names) as string[], directors: JSON.parse(found.directors) as string[],
		offers: offers.results.map((o) => ({ service: o.service, link: o.link, expiresAt: o.expires_at })), poster: found.poster_url, tall: found.tall_url, wide: found.wide_url,
	};
}

export interface DueTitle { id: string; kind: Kind; name: string; overview: string; genres: string[] }
const OFFERED = "EXISTS (SELECT 1 FROM offers o WHERE o.title_id = t.id)";
/** Titles in the search index that are no longer on any service. */
export async function titlesGone(db: D1Database, limit: number): Promise<string[]> {
	const { results } = await db.prepare(`SELECT id FROM titles t WHERE embedded_at IS NOT NULL AND NOT ${OFFERED} LIMIT ?`).bind(limit).all<{ id: string }>();
	return results.map((r) => r.id);
}
/** Titles on a service whose description isn't in the search index yet, the most popular first. */
export async function titlesDue(db: D1Database, limit: number): Promise<DueTitle[]> {
	const { results } = await db.prepare(`SELECT id, kind, name, overview, genres FROM titles t WHERE embedded_at IS NULL AND ${OFFERED} ORDER BY rank LIMIT ?`).bind(limit).all<Row>();
	return results.map((r) => ({ id: r.id, kind: r.kind, name: r.name, overview: r.overview, genres: JSON.parse(r.genres) as string[] }));
}
/** When they went into the index, or null once they're out of it. */
export async function markEmbedded(db: D1Database, ids: string[], now: Date | null): Promise<void> {
	await db.prepare("UPDATE titles SET embedded_at = ? WHERE id IN (SELECT value FROM json_each(?))").bind(now?.toISOString() ?? null, JSON.stringify(ids)).run();
}

export interface JudgedTitle { id: string; kind: Kind; name: string; year: number | null; overview: string; genres: string[] }
/** Family and animated titles not yet judged for children, the most popular first. */
export async function titlesToJudge(db: D1Database, limit: number): Promise<JudgedTitle[]> {
	const { results } = await db.prepare(`SELECT id, kind, name, year, overview, genres FROM titles t WHERE for_kids IS NULL AND ${OFFERED}
		AND id IN (SELECT title_id FROM title_genres WHERE genre IN ('family', 'animation')) ORDER BY rank LIMIT ?`).bind(limit).all<Omit<JudgedTitle, "genres"> & { genres: string }>();
	return results.map((r) => ({ ...r, genres: JSON.parse(r.genres) as string[] }));
}
/** All of `ids` are judged: `fine` ones as fine for children, the rest not. */
export async function saveJudged(db: D1Database, ids: string[], fine: string[]): Promise<void> {
	await db.batch([
		db.prepare("UPDATE titles SET for_kids = id IN (SELECT value FROM json_each(?2)) WHERE id IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(ids), JSON.stringify(fine)),
		// What they were like was chosen without knowing.
		db.prepare("DELETE FROM like_lists WHERE title_id IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(ids)),
	]);
}
