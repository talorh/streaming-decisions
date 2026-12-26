// One title: its page, its pictures, and its turn to go into the search index.
import { notFound } from "../../app/errors.ts";
import type { Kind } from "./catalogue-repository.ts";

export interface Offered { service: string; link: string; expiresAt: string | null }
export interface Title {
	id: string; kind: Kind; name: string; year: number | null; overview: string; runtime: number | null; seasons: number | null; rating: number | null;
	genres: string[]; cast: string[]; directors: string[]; offers: Offered[]; hasPoster: boolean; hasWide: boolean; hasTall: boolean;
}
interface Row {
	id: string; kind: Kind; name: string; year: number | null; overview: string; runtime: number | null; seasons: number | null; rating: number | null;
	genres: string; cast_names: string; directors: string; poster_url: string | null; tall_url: string | null; wide_url: string | null;
}

export async function requireTitle(db: D1Database, id: string, now: Date): Promise<Title> {
	const [found, offers] = await Promise.all([
		db.prepare("SELECT id, kind, name, year, overview, runtime, seasons, rating, genres, cast_names, directors, poster_url, tall_url, wide_url FROM titles WHERE id = ?").bind(id).first<Row>(),
		db.prepare("SELECT service, link, expires_at FROM offers WHERE title_id = ? AND (expires_at IS NULL OR expires_at > ?)").bind(id, now.toISOString()).all<{ service: string; link: string; expires_at: string | null }>(),
	]);
	if (!found) throw notFound("Title");
	return {
		id: found.id, kind: found.kind, name: found.name, year: found.year, overview: found.overview, runtime: found.runtime, seasons: found.seasons, rating: found.rating,
		genres: JSON.parse(found.genres) as string[], cast: JSON.parse(found.cast_names) as string[], directors: JSON.parse(found.directors) as string[],
		offers: offers.results.map((o) => ({ service: o.service, link: o.link, expiresAt: o.expires_at })), hasPoster: found.poster_url !== null, hasWide: found.wide_url !== null, hasTall: found.tall_url !== null,
	};
}

export type Picture = "poster" | "tall" | "wide";
const COLUMN: Record<Picture, string> = { poster: "poster_url", tall: "tall_url", wide: "wide_url" };
export const pictureUrl = (db: D1Database, id: string, picture: Picture): Promise<string | null> =>
	db.prepare(`SELECT ${COLUMN[picture]} AS url FROM titles WHERE id = ?`).bind(id).first<string>("url");

export interface DueTitle { id: string; kind: Kind; name: string; year: number | null; overview: string; genres: string[]; cast: string[] }
/** Titles whose description isn't in the search index yet, the most popular first. */
export async function titlesDue(db: D1Database, limit: number): Promise<DueTitle[]> {
	const { results } = await db.prepare("SELECT id, kind, name, year, overview, genres, cast_names FROM titles WHERE embedded_at IS NULL ORDER BY rank LIMIT ?").bind(limit).all<Row>();
	return results.map((r) => ({ id: r.id, kind: r.kind, name: r.name, year: r.year, overview: r.overview, genres: JSON.parse(r.genres) as string[], cast: JSON.parse(r.cast_names) as string[] }));
}
export async function markEmbedded(db: D1Database, ids: string[], now: Date): Promise<void> {
	await db.prepare("UPDATE titles SET embedded_at = ? WHERE id IN (SELECT value FROM json_each(?))").bind(now.toISOString(), JSON.stringify(ids)).run();
}
