// Puts the downloaded catalogue (scripts/film-pages.mjs, .data/) into a database: titles, arrivals and this week's
// popular ones. Safe to run again. Several batches go at once, each its own statements.
//   node --no-warnings scripts/load-catalogue.mjs <d1-id>[,<d1-id>] [--count] [--first] [--extra]
//   --count: says what's there and stops. --first: one batch only, to see that it works.
//   --extra: only the all-time lists, basketball and .data/extra.ndjson (titles looked up one at a time).
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { arrivalWrite, hotWrites, titleWrites } from "../src/features/catalogue/catalogue-writes.ts";
import { toArrivals, toTitle } from "../src/features/catalogue/from-api.ts";
import { mix } from "../src/jobs/refresh-catalogue.ts";

const CF = resolve("node_modules/.bin/cf"), AT_ONCE = 6;
/** Bytes in one batch: cf takes it on the command line, where Linux allows 128 KB for one value. */
const MOST = 120_000;
const run = promisify(execFile), env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: "aedc13c6c38a9b3b87360001281eadd0" };
/** Each list's place in popularity: how far apart its titles are spread, so the lists fold into one order. */
const SPREAD = { "movie-2020s": 2, "series-2020s": 2, "movie-2005s": 3, "series-older": 3, "movie-older": 5, "free-movie": 14, "free-series": 10, "extra": 40, "alltime-movie": 3, "alltime-series": 3, "basketball": 40 };
const pages = (id) => readFileSync(`.data/${id}.ndjson`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const showsIn = (id) => pages(id).flatMap((p) => (Array.isArray(p.shows) ? p.shows : Object.values(p.shows ?? {})));

const titles = new Map();
let unread = 0;
const add = (show, rank) => {
	const t = toTitle(show, rank);
	if (!t) { unread++; return null; }
	const had = titles.get(t.id);
	if (!had) titles.set(t.id, t);
	else if (rank !== null && (had.rank === null || rank < had.rank)) had.rank = rank;
	return t.id;
};
const extra = process.argv.includes("--extra");
for (const [id, spread] of Object.entries(SPREAD).filter(([id]) => !extra || ["extra", "alltime-movie", "alltime-series", "basketball"].includes(id))) if (existsSync(`.data/${id}.ndjson`)) showsIn(id).forEach((s, i) => add(s, i * spread + (["extra", "basketball"].includes(id) ? 600 : 1)));
const hot = extra ? [] : mix(["hot-movie", "hot-series"].map((id) => showsIn(id).map((s) => add(s, null)).filter(Boolean).slice(0, 60)));
if (!extra) for (const id of ["new", "expiring"]) for (const s of showsIn(id)) add(s, null);
const arrivals = toArrivals(pages("new").flatMap((p) => p.changes));
const all = [...titles.values()].filter((t) => t.offers.length > 0);
console.log(`load-catalogue: ${all.length} titles (${all.filter((t) => t.kind === "movie").length} films), ${arrivals.length} arrivals, ${unread} couldn't be read`);
if (process.argv.includes("--count")) process.exit(0);

const now = new Date().toISOString(), text = (writes) => JSON.stringify(writes);
/** The list in as few batches as fit, each as the statements that write it. */
function batches(list, toWrites) {
	const writes = toWrites(list);
	if (Buffer.byteLength(text(writes)) <= MOST) return [writes];
	if (list.length === 1) throw new Error(`Too long to send: ${text(list).slice(0, 200)}`);
	const half = Math.ceil(list.length / 2);
	return [...batches(list.slice(0, half), toWrites), ...batches(list.slice(half), toWrites)];
}
const write = (d1, writes) => run(CF, ["d1", "query", d1, "--batch", text(writes)], { env, maxBuffer: 1 << 28 });
async function writeAll(each) {
	const work = process.argv[2].split(",").flatMap((d1) => each.map((writes) => () => write(d1, writes)));
	const lane = async () => { for (let next = work.shift(); next; next = work.shift()) await next(); };
	await Promise.all(Array.from({ length: AT_ONCE }, lane));
}
const first = process.argv.includes("--first"), some = (list) => (first ? list.slice(0, 1) : list);
await writeAll(some(batches(all, (list) => titleWrites(list, now))));
// After the titles, as they go by what's there.
if (!extra) await writeAll([...some(batches(arrivals, (list) => [arrivalWrite(list)])), ...(first ? [] : [hotWrites(hot)])]);
console.log("load-catalogue: done");
