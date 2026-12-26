// About 3am in Melbourne: what's new on the services, what has gone, what's leaving, and this week's popular titles. Each
// step is safe to run again, and one failing doesn't stop the rest.
import type { AppDeps } from "../app/deps.ts";
import { saveArrivals, saveHot, saveTitles } from "../features/catalogue/catalogue-repository.ts";
import { type NewTitle, toArrivals, toTitle } from "../features/catalogue/from-api.ts";
import type { ChangeKind, FilmPage } from "../platform/film-api.ts";
import { DAY_MS } from "../shared/time.ts";
import { lastGoodRun } from "./job-runs.ts";

/** cloudflare.config.ts's trigger must match. */
export const DAILY_CRON = "30 16 * * *";
/** The film API keeps changes for 31 days. */
const FURTHEST_MS = 30 * DAY_MS;
const PAGES: Record<ChangeKind, number> = { new: 8, removed: 6, expiring: 4 };
const POPULAR_PAGES = 3;
/** The film API requests one refresh can use. */
export const REFRESH_REQUESTS = PAGES.new + PAGES.removed + PAGES.expiring + 2 * POPULAR_PAGES;

const titlesIn = (page: FilmPage): NewTitle[] => page.shows.map((s) => toTitle(s)).filter((t) => t !== null);

export async function refreshCatalogue(deps: AppDeps): Promise<Record<string, unknown>> {
	const last = (await lastGoodRun(deps.db, "refresh-catalogue"))?.getTime() ?? deps.now().getTime() - DAY_MS;
	// An hour over, so nothing falls between two runs.
	const from = new Date(Math.max(last - 3_600_000, deps.now().getTime() - FURTHEST_MS));
	const did: Record<string, number> = {};
	const errors: unknown[] = [];
	const step = async (name: string, work: () => Promise<number>) => {
		try { did[name] = await work(); } catch (err) { errors.push(new Error(`${name}: ${String(err)}`, { cause: err })); }
	};
	const save = async (page: FilmPage) => {
		const titles = titlesIn(page);
		if (titles.length) await saveTitles(deps.db, titles, deps.now());
		return titles.length;
	};
	for (const kind of ["new", "removed", "expiring"] as const) {
		await step(kind, async () => {
			let saved = 0, cursor: string | null = null;
			for (let n = 0; n < PAGES[kind]; n++) {
				const page: FilmPage = await deps.films.changes(kind, { cursor, ...(kind === "expiring" ? {} : { from }) });
				saved += await save(page);
				if (kind === "new" && page.changes.length) await saveArrivals(deps.db, toArrivals(page.changes));
				cursor = page.next;
				if (!cursor) break;
			}
			return saved;
		});
	}
	await step("popular", async () => {
		const lists: string[][] = [];
		for (const kind of ["movie", "series"] as const) {
			const ids: string[] = [];
			let cursor: string | null = null;
			for (let n = 0; n < POPULAR_PAGES; n++) {
				const page: FilmPage = await deps.films.list({ kind, by: "popularity_1week" }, cursor);
				await save(page);
				ids.push(...titlesIn(page).map((t) => t.id));
				cursor = page.next;
				if (!cursor) break;
			}
			lists.push(ids);
		}
		const mixed = mix(lists);
		if (mixed.length) await saveHot(deps.db, mixed);
		return mixed.length;
	});
	if (errors.length) throw new AggregateError(errors, `${errors.length} steps of the catalogue's refresh failed`);
	return did;
}

/** The lists dealt out one from each in turn: a film, a show, a film. */
export function mix(lists: string[][]): string[] {
	const longest = Math.max(0, ...lists.map((l) => l.length));
	return Array.from({ length: longest }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat();
}
