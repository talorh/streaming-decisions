// Downloads the film API's Australian catalogue into .data/ (git-ignored), a page of 20 titles a request, picking up
// where it stopped. The plan allows 1,000 requests a month, so pages are kept and never asked for twice:
//   node scripts/film-pages.mjs [--stop-at 900]      stops once the month's count reaches that
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const BASE = "https://api.movieofthenight.com/v4";
const DIR = ".data", STATE = `${DIR}/state.json`;
const key = JSON.parse(readFileSync(".secrets.film.json", "utf8")).STREAMING_API_KEY;
const at = process.argv.indexOf("--stop-at");
const stopAt = at > 0 ? Number(process.argv[at + 1]) : 900;
const PAID = ["netflix", "stan", "binge", "disney", "prime", "hbo", "apple", "paramount", "britbox", "acorntv", "amc", "shudder", "crunchyroll", "hayu", "mubi", "kanopy"];
const FREE = ["abciview", "sbsondemand", "sevenplus", "ninenow", "ten", "tubi"];
const ALL = [...PAID.map((s) => `${s}.subscription`), ...FREE.map((s) => `${s}.free`)].join(",");
const free = FREE.slice(0, 5).map((s) => `${s}.free`).join(",");
const titles = (id, pages, show_type, order_by, more = {}) =>
	({ id, pages, path: "/shows/search/filters", query: { country: "au", series_granularity: "show", show_type, order_by, order_direction: "desc", catalogs: ALL, ...more } });
const changes = (id, pages, change_type) => ({ id, pages, path: "/changes", query: { country: "au", change_type, item_type: "show", catalogs: ALL, order_direction: change_type === "expiring" ? "asc" : "desc" } });
const PLAN = [
	titles("hot-movie", 10, "movie", "popularity_1week"), titles("hot-series", 10, "series", "popularity_1week"),
	changes("new", 30, "new"), changes("expiring", 24, "expiring"),
	// The past year's popularity runs out of well-known older films within a few pages, so those come by all time.
	titles("alltime-movie", 400, "movie", "popularity_alltime", { year_max: 2019 }), titles("alltime-series", 150, "series", "popularity_alltime", { year_max: 2019 }),
	titles("free-movie", 40, "movie", "popularity_1year", { catalogs: free }), titles("free-series", 40, "series", "popularity_1year", { catalogs: free }),
	titles("movie-2020s", 160, "movie", "popularity_1year", { year_min: 2020 }),
	titles("movie-2005s", 160, "movie", "popularity_1year", { year_min: 2005, year_max: 2019 }),
	titles("movie-older", 100, "movie", "popularity_1year", { year_max: 2004 }),
	titles("series-2020s", 160, "series", "popularity_1year", { year_min: 2020 }),
	titles("series-older", 140, "series", "popularity_1year", { year_max: 2019 }),
];

mkdirSync(DIR, { recursive: true });
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {};
let used = 0;
/** One list, page after page (each page's cursor comes from the one before); the lists run side by side. */
async function download(step) {
	const s = (state[step.id] ??= { page: 0, cursor: null, done: false });
	while (!s.done && s.page < step.pages) {
		if (used >= stopAt) { console.log(`film-pages: ${step.id} stopped at page ${s.page}: ${used} requests this month`); return; }
		const query = new URLSearchParams({ ...step.query, ...(s.cursor ? { cursor: s.cursor } : {}) });
		const res = await fetch(`${BASE}${step.path}?${query}`, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(30_000) });
		used = Math.max(used, Number(res.headers.get("x-quota-used") ?? used + 1));
		if (!res.ok) { throw new Error(`${step.id} page ${s.page + 1} failed (${res.status}): ${(await res.text()).slice(0, 200)}`); }
		const body = await res.json();
		appendFileSync(`${DIR}/${step.id}.ndjson`, `${JSON.stringify(body)}\n`);
		Object.assign(s, { page: s.page + 1, cursor: body.nextCursor ?? null, done: !body.hasMore });
		writeFileSync(STATE, JSON.stringify(state));
		if (s.page % 25 === 0) console.log(`film-pages: ${step.id} ${s.page} pages, ${used} requests this month`);
	}
	console.log(`film-pages: ${step.id} finished at ${s.page} pages`);
}
const failed = (await Promise.allSettled(PLAN.map(download))).filter((r) => r.status === "rejected");
for (const f of failed) console.error(`film-pages: ${f.reason.message}`);
console.log(`film-pages: ${used} requests this month`);
process.exit(failed.length ? 1 : 0);
