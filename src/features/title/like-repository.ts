import { DAY_MS } from "../../shared/time.ts";

/** A row of "More like this", by its titles' ids. The first has no heading of its own. */
export interface LikeRow { heading: string | null; ids: string[] }
/** The catalogue grows and titles move, so a list is made again after this. */
const LASTS_MS = 14 * DAY_MS;

export async function savedRows(db: D1Database, id: string, now: Date): Promise<LikeRow[] | null> {
	const rows = await db.prepare("SELECT rows FROM like_lists WHERE title_id = ? AND made_at > ?").bind(id, new Date(now.getTime() - LASTS_MS).toISOString()).first<string>("rows");
	return rows ? JSON.parse(rows) as LikeRow[] : null;
}
export async function saveRows(db: D1Database, id: string, rows: LikeRow[], now: Date): Promise<void> {
	await db.prepare("INSERT INTO like_lists (title_id, rows, made_at) VALUES (?1, ?2, ?3) ON CONFLICT (title_id) DO UPDATE SET rows = ?2, made_at = ?3").bind(id, JSON.stringify(rows), now.toISOString()).run();
}
