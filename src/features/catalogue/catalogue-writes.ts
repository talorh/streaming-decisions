// The statements that put titles in the database: each takes one JSON text, so a batch of titles is one bound value
// however many there are. The Worker's repository and scripts/load-catalogue.mjs both run these.
import type { Arrival, NewTitle } from "./from-api.ts";

export interface Write { sql: string; params: string[] }

const TITLES = `INSERT INTO titles (id, kind, name, search, year, overview, runtime, seasons, rating, genres, cast_names, directors, poster_url, tall_url, wide_url, rank, updated_at)
SELECT value->>'id', value->>'kind', value->>'name', value->>'search', value->>'year', value->>'overview', value->>'runtime', value->>'seasons', value->>'rating',
	value->'genres', value->'cast', value->'directors', value->>'poster', value->>'tall', value->>'wide', coalesce(value->>'rank', 1000000), ?2
FROM json_each(?1) WHERE true
ON CONFLICT (id) DO UPDATE SET name = excluded.name, search = excluded.search, year = excluded.year, runtime = excluded.runtime, seasons = excluded.seasons,
	rating = excluded.rating, genres = excluded.genres, cast_names = excluded.cast_names, directors = excluded.directors, poster_url = excluded.poster_url,
	tall_url = excluded.tall_url, wide_url = excluded.wide_url, updated_at = excluded.updated_at,
	rank = min(titles.rank, excluded.rank),
	embedded_at = CASE WHEN titles.overview = excluded.overview AND titles.name = excluded.name THEN titles.embedded_at END,
	for_kids = CASE WHEN titles.overview = excluded.overview AND titles.name = excluded.name AND titles.genres = excluded.genres THEN titles.for_kids END, overview = excluded.overview`;
const clear = (table: string) => `DELETE FROM ${table} WHERE title_id IN (SELECT value->>'id' FROM json_each(?1))`;
const PARTS = [
	clear("offers"), "INSERT INTO offers (title_id, service, link, expires_at) SELECT t.value->>'id', o.value->>'service', o.value->>'link', o.value->>'expiresAt' FROM json_each(?1) t, json_each(t.value, '$.offers') o",
	clear("title_genres"), "INSERT OR IGNORE INTO title_genres (genre, title_id) SELECT g.value, t.value->>'id' FROM json_each(?1) t, json_each(t.value, '$.genres') g",
	clear("people"), "INSERT INTO people (title_id, name, search) SELECT t.value->>'id', p.value->>'name', p.value->>'search' FROM json_each(?1) t, json_each(t.value, '$.people') p",
];

/** Titles, each once, with their offers, genres and people replaced whole. */
export function titleWrites(titles: NewTitle[], nowIso: string): Write[] {
	const text = JSON.stringify(titles);
	return [{ sql: TITLES, params: [text, nowIso] }, ...PARTS.map((sql) => ({ sql, params: [text] }))];
}

/** Arrivals of titles the database has. */
export const arrivalWrite = (arrivals: Arrival[]): Write => ({
	sql: `INSERT INTO arrivals (title_id, service, arrived_at) SELECT value->>'titleId', value->>'service', max(value->>'at') FROM json_each(?1)
WHERE value->>'titleId' IN (SELECT id FROM titles) GROUP BY 1, 2 ON CONFLICT (title_id, service) DO UPDATE SET arrived_at = max(arrived_at, excluded.arrived_at)`,
	params: [JSON.stringify(arrivals)],
});

/** This week's popular titles, most popular first, in place of last week's. */
export const hotWrites = (ids: string[]): Write[] => [
	{ sql: "UPDATE titles SET hot = NULL WHERE hot IS NOT NULL", params: [] },
	{ sql: "UPDATE titles SET hot = (SELECT key FROM json_each(?1) WHERE value = titles.id) WHERE id IN (SELECT value FROM json_each(?1))", params: [JSON.stringify(ids)] },
];
