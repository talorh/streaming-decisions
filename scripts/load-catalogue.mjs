// Puts the downloaded catalogue (scripts/film-pages.mjs, .data/) into a database: titles, arrivals and this week's
// popular ones. Safe to run again. Several batches go at once, each its own statements.
//   node --no-warnings scripts/load-catalogue.mjs <d1-id>[,<d1-id>] [--count] [--first] [--extra]
//   --count: says what's there and stops. --first: one batch only, to see that it works.
//   --extra: only the all-time lists, basketball and .data/extra.ndjson (titles looked up one at a time).
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { arrivalWrite, hotWrites, titleWrites } from "../src/features/catalogue/catalogue-writes.ts";
import { toArrivals, toTitle } from "../src/features/catalogue/from-api.ts";
import { mix } from "../src/jobs/refresh-catalogue.ts";

/** The one release that takes a batch from a file ("@file"): 1.4.0 doesn't, and a batch is too long for a command
 * line. It's run from outside the project, as cf hands over to the version the project it's in has. */
const CF = "cf@1.0.0-rc.1";
const A_BATCH = 150, AT_ONCE = 6;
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

const dir = mkdtempSync(join(tmpdir(), "decisions-"));
const now = new Date().toISOString();
let files = 0;
async function write(d1, writes) {
	const file = join(dir, `${files++}.json`);
	writeFileSync(file, JSON.stringify(writes));
	await run("npx", ["--yes", CF, "d1", "query", d1, "--batch", `@${file}`], { env, cwd: dir, maxBuffer: 1 << 28 });
}
try {
	const batches = Array.from({ length: process.argv.includes("--first") ? 1 : Math.ceil(all.length / A_BATCH) }, (_, i) => all.slice(i * A_BATCH, (i + 1) * A_BATCH));
	const dbs = process.argv[2].split(",");
	const work = dbs.flatMap((d1) => batches.map((b) => () => write(d1, titleWrites(b, now))));
	const lane = async () => { for (let next = work.shift(); next; next = work.shift()) await next(); };
	await Promise.all(Array.from({ length: AT_ONCE }, lane));
	if (!extra) await Promise.all(dbs.map((d1) => write(d1, [arrivalWrite(arrivals), ...hotWrites(hot)])));
	console.log(`load-catalogue: done, ${dbs.length} database(s)`);
} finally {
	rmSync(dir, { recursive: true, force: true });
}
