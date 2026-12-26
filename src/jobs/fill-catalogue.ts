// After the nightly refresh, with whatever requests the month can spare: the rest of the changes when it couldn't read
// them all, then more of the titles the first load didn't reach, most popular first. Each list carries on where it stopped the night before, until it ends.
import type { AppDeps } from "../app/deps.ts";
import { saveTitles } from "../features/catalogue/catalogue-repository.ts";
import { toTitle } from "../features/catalogue/from-api.ts";
import { A_PAGE, KEEP_BACK, type ListQuery } from "../platform/film-api.ts";
import { isBehind, readChanges } from "./read-changes.ts";
import { REFRESH_REQUESTS } from "./refresh-catalogue.ts";

/** One night's most, so a run stays short. */
export const MOST_A_NIGHT = 100;

/** `spread`: how far apart its titles are placed in popularity, so the lists fold into one order. */
interface List { id: string; query: ListQuery; spread: number }
/** Those in a group take turns; the next group waits until they've all ended. */
const GROUPS: List[][] = [
	[{ id: "older-movie", query: { kind: "movie", by: "popularity_alltime", maxYear: 2019 }, spread: 3 }, { id: "older-series", query: { kind: "series", by: "popularity_alltime", maxYear: 2019 }, spread: 3 }],
	[{ id: "recent-movie", query: { kind: "movie", by: "popularity_1year", minYear: 2020 }, spread: 2 }, { id: "recent-series", query: { kind: "series", by: "popularity_1year", minYear: 2020 }, spread: 2 }],
];
interface Progress { list: string; pages: number; cursor: string | null; done: number }

/** Requests tonight can use, once every refresh left in the month (they reset on the 1st, UTC) has its own put aside. */
export function spare(left: number | null, now: Date): number {
	if (left === null) return 0;
	const nightsAfter = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate();
	return Math.max(0, Math.min(MOST_A_NIGHT, left - KEEP_BACK - nightsAfter * REFRESH_REQUESTS));
}

export async function fillCatalogue(deps: AppDeps): Promise<Record<string, unknown>> {
	const { results } = await deps.db.prepare("SELECT list, pages, cursor, done FROM fill_progress").all<Progress>();
	const progress = new Map(results.map((p) => [p.list, p]));
	const at = (l: List): Progress => progress.get(l.id) ?? { list: l.id, pages: 0, cursor: null, done: 0 };
	const failed = new Map<string, Error>();
	const most = spare(deps.films.left(), deps.now());
	let requests = 0, titles = 0;
	for (const kind of ["removed", "new"] as const) {
		if (requests < most && (await isBehind(deps.db, kind))) requests += (await readChanges(deps, kind, most - requests)).requests;
	}
	for (; requests < most; requests++) {
		const group = GROUPS.find((g) => g.some((l) => !at(l).done && !failed.has(l.id)));
		const list = group?.filter((l) => !at(l).done && !failed.has(l.id)).sort((a, b) => at(a).pages - at(b).pages)[0];
		if (!list) break;
		try {
			const { pages, cursor } = at(list), page = await deps.films.list(list.query, cursor);
			const found = page.shows.map((s, i) => toTitle(s, (pages * A_PAGE + i) * list.spread + 1)).filter((t) => t !== null).filter((t) => t.offers.length > 0);
			if (found.length) await saveTitles(deps.db, found, deps.now());
			const next: Progress = { list: list.id, pages: pages + 1, cursor: page.next, done: page.next ? 0 : 1 };
			await deps.db.prepare("INSERT INTO fill_progress (list, pages, cursor, done) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (list) DO UPDATE SET pages = ?2, cursor = ?3, done = ?4").bind(next.list, next.pages, next.cursor, next.done).run();
			progress.set(list.id, next);
			titles += found.length;
		} catch (err) {
			failed.set(list.id, new Error(`${list.id}: ${String(err)}`, { cause: err }));
		}
	}
	if (failed.size) throw new AggregateError([...failed.values()], `${failed.size} lists stopped early after ${requests} requests; they carry on from the same page next time`);
	return { requests, titles, spare: most, listsLeft: GROUPS.flat().filter((l) => !at(l).done).length };
}
