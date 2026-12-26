// Reads of the catalogue. Everything shown is on a service that's switched on (`services`) and hasn't left it.
import { arrivalWrite, hotWrites, titleWrites, type Write } from "./catalogue-writes.ts";
import type { Arrival, NewTitle } from "./from-api.ts";

export type Kind = "movie" | "series";
export interface Card {
	id: string; kind: Kind; name: string; year: number | null; overview: string; runtime: number | null; seasons: number | null; rating: number | null;
	genres: string[]; forKids: boolean; cast: string[]; services: string[]; expiresAt: string | null; poster: string | null; tall: string | null; wide: string | null;
}
export type Sort = "popular" | "rated" | "newest";
export interface Wanted {
	services: string[]; now: Date; kind?: Kind | undefined; genres?: string[] | undefined; without?: string[] | undefined; sort?: Sort | undefined;
	maxMinutes?: number | undefined; minYear?: number | undefined; maxYear?: number | undefined; minRating?: number | undefined; ids?: string[] | undefined;
	forKids?: boolean | undefined; hot?: boolean | undefined; arrivedSince?: string | undefined; leavingBy?: string | undefined; limit: number; offset?: number | undefined;
}
interface Row {
	id: string; kind: Kind; name: string; year: number | null; overview: string; runtime: number | null; seasons: number | null; rating: number | null;
	genres: string; for_kids: number; cast_names: string; services: string; expires_at: string | null; poster_url: string | null; tall_url: string | null; wide_url: string | null;
}

const ORDER: Record<Sort, string> = { popular: "t.rank", rated: "t.rating DESC, t.rank", newest: "t.year DESC, t.rank" };
const ON = "o.title_id = t.id AND o.service IN (SELECT value FROM json_each(?1)) AND (o.expires_at IS NULL OR o.expires_at > ?2)";
/** Judged fine for children, or listed as family while it waits to be judged. */
export const FOR_KIDS = "coalesce(t.for_kids, EXISTS (SELECT 1 FROM title_genres k WHERE k.title_id = t.id AND k.genre = 'family'))";
export const CARD = `t.id, t.kind, t.name, t.year, t.overview, t.runtime, t.seasons, t.rating, t.genres, ${FOR_KIDS} AS for_kids, t.cast_names, t.poster_url, t.tall_url, t.wide_url,
	(SELECT json_group_array(o.service) FROM offers o WHERE ${ON}) AS services, (SELECT max(coalesce(o.expires_at, '9999')) FROM offers o WHERE ${ON}) AS expires_at`;
export const SHOWN = `EXISTS (SELECT 1 FROM offers o WHERE ${ON})`;

export const toCard = (r: Row): Card => ({
	id: r.id, kind: r.kind, name: r.name, year: r.year, overview: r.overview, runtime: r.runtime, seasons: r.seasons, rating: r.rating, genres: JSON.parse(r.genres) as string[], forKids: r.for_kids === 1, cast: JSON.parse(r.cast_names) as string[],
	services: JSON.parse(r.services) as string[], expiresAt: r.expires_at === "9999" ? null : r.expires_at, poster: r.poster_url, tall: r.tall_url, wide: r.wide_url,
});

/** Titles matching everything asked for, in order. */
export async function listCards(db: D1Database, w: Wanted): Promise<Card[]> {
	const params: Array<string | number> = [JSON.stringify(w.services), w.now.toISOString()];
	const at = (value: string | number) => `?${params.push(value)}`;
	const where = [SHOWN];
	if (w.kind) where.push(`t.kind = ${at(w.kind)}`);
	if (w.genres?.length) where.push(`EXISTS (SELECT 1 FROM title_genres g WHERE g.title_id = t.id AND g.genre IN (SELECT value FROM json_each(${at(JSON.stringify(w.genres))})))`);
	if (w.without?.length) where.push(`NOT EXISTS (SELECT 1 FROM title_genres g WHERE g.title_id = t.id AND g.genre IN (SELECT value FROM json_each(${at(JSON.stringify(w.without))})))`);
	if (w.maxMinutes) where.push(`(t.kind = 'series' OR t.runtime <= ${at(w.maxMinutes)})`);
	if (w.minYear) where.push(`t.year >= ${at(w.minYear)}`);
	if (w.maxYear) where.push(`t.year <= ${at(w.maxYear)}`);
	if (w.minRating) where.push(`t.rating >= ${at(w.minRating)}`);
	if (w.ids) where.push(`t.id IN (SELECT value FROM json_each(${at(JSON.stringify(w.ids))}))`);
	if (w.forKids) where.push(`${FOR_KIDS} = 1`);
	if (w.hot) where.push("t.hot IS NOT NULL");
	if (w.arrivedSince) where.push(`t.id IN (SELECT a.title_id FROM arrivals a WHERE a.arrived_at >= ${at(w.arrivedSince)} AND a.service IN (SELECT value FROM json_each(?1)))`);
	// Leaving means leaving every service that's switched on: still being on another one isn't leaving.
	if (w.leavingBy) where.push(`t.id IN (SELECT e.title_id FROM offers e WHERE e.expires_at <= ${at(w.leavingBy)}) AND NOT EXISTS (SELECT 1 FROM offers o WHERE ${ON} AND (o.expires_at IS NULL OR o.expires_at > ${at(w.leavingBy)}))`);
	const order = w.hot ? "t.hot" : w.leavingBy ? "expires_at, t.rank" : ORDER[w.sort ?? "popular"];
	const { results } = await db.prepare(`SELECT ${CARD} FROM titles t WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT ${at(w.limit)} OFFSET ${at(w.offset ?? 0)}`).bind(...params).all<Row>();
	return results.map(toCard);
}

export async function runWrites(db: D1Database, writes: Write[]): Promise<void> {
	await db.batch(writes.map((w) => db.prepare(w.sql).bind(...w.params)));
}
export const saveTitles = (db: D1Database, titles: NewTitle[], now: Date): Promise<void> => runWrites(db, titleWrites(titles, now.toISOString()));
export const saveArrivals = (db: D1Database, arrivals: Arrival[]): Promise<void> => runWrites(db, [arrivalWrite(arrivals)]);
export const saveHot = (db: D1Database, ids: string[]): Promise<void> => runWrites(db, hotWrites(ids));
