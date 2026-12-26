// What's new on the services, or gone from them, oldest first. A busy day has more than one night reads, so each kind
// keeps its place and the next run carries on from there.
import type { AppDeps } from "../app/deps.ts";
import { saveArrivals, saveTitles } from "../features/catalogue/catalogue-repository.ts";
import { toArrivals, toTitle } from "../features/catalogue/from-api.ts";
import { DAY_MS } from "../shared/time.ts";

export type Followed = "removed" | "new";
/** The film API keeps changes for 31 days. */
const FURTHEST_MS = 30 * DAY_MS;
interface Place { since: string; cursor: string | null }

const placeOf = (db: D1Database, kind: Followed) => db.prepare("SELECT since, cursor FROM change_progress WHERE kind = ?").bind(kind).first<Place>();

/** Whether the last run stopped before the end. */
export const isBehind = async (db: D1Database, kind: Followed): Promise<boolean> => (await placeOf(db, kind))?.cursor != null;

/** Reads up to `most` pages (25 changes each). */
export async function readChanges(deps: AppDeps, kind: Followed, most: number): Promise<{ saved: number; requests: number }> {
	const started = deps.now().getTime(), place = await placeOf(deps.db, kind), oldest = started - FURTHEST_MS;
	const since = place ? Date.parse(place.since) : started - DAY_MS;
	const from = new Date(Math.max(since, oldest));
	let cursor = since < oldest ? null : place?.cursor ?? null, saved = 0, requests = 0;
	const keepPlace = (at: Date, next: string | null) =>
		deps.db.prepare("INSERT INTO change_progress (kind, since, cursor) VALUES (?1, ?2, ?3) ON CONFLICT (kind) DO UPDATE SET since = ?2, cursor = ?3").bind(kind, at.toISOString(), next).run();
	while (requests < most) {
		const page = await deps.films.changes(kind, { from, cursor });
		requests++;
		const titles = page.shows.map((s) => toTitle(s)).filter((t) => t !== null);
		if (titles.length) await saveTitles(deps.db, titles, deps.now());
		if (kind === "new" && page.changes.length) await saveArrivals(deps.db, toArrivals(page.changes));
		saved += titles.length;
		cursor = page.next;
		// At the end, the next run asks from this one, an hour over so nothing falls between the two.
		await (cursor ? keepPlace(from, cursor) : keepPlace(new Date(started - 3_600_000), null));
		if (!cursor) break;
	}
	return { saved, requests };
}
