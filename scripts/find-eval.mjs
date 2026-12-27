// Measures Find from end to end (src/features/find/ask-service.ts): the site's own code, prompts and models over a copy of
// the live catalogue (scripts/copy-catalogue.mjs) and the live search index, so nothing is spent of the site's limits.
// It checks what's certain (find-questions.mjs). Read the rows yourself with --show: no model marks them well enough.
//   node --no-warnings scripts/find-eval.mjs [<words in the question>] [--times 3] [--show]
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { suggest } from "../src/features/find/ask-service.ts";
import { createAi } from "../src/platform/workers-ai.ts";
import { createTitleIndex } from "../src/platform/title-index.ts";
import { SERVICES } from "../src/shared/services.ts";
import { searchable } from "../src/shared/words.ts";
import { asD1 } from "../tests/helpers/d1-sqlite.ts";
import { cf } from "./cf.mjs";
import { QUESTIONS } from "./find-questions.mjs";

const args = process.argv.slice(2), flag = (name) => args.includes(name);
const times = Number(args[args.indexOf("--times") + 1]) || 1;
const word = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--times");
const AT_ONCE = 6;

const dir = mkdtempSync(join(tmpdir(), "decisions-eval-"));
copyFileSync(".data/catalogue.sqlite", join(dir, "db.sqlite"));
const now = new Date();
const ask = (model, input) => cf(["ai", "run", model, "--body", JSON.stringify(input)], 120_000);
let limited = 0;
/** Asking this much at once can pass the account's limit for a minute, which one family never does: it waits and asks again. */
const run = (model, input) => ask(model, input).catch(async (err) => {
	if (!/rate limit/i.test(String(err))) throw err;
	limited++;
	await new Promise((done) => { setTimeout(done, 2000); });
	return ask(model, input);
});
const index = {
	query: (values, o) => cf(["vectorize", "vectors", "query", "decisions", "--body", JSON.stringify({ vector: values, topK: o.topK, ...(o.filter ? { filter: o.filter } : {}) })]),
	getByIds: (ids) => cf(["vectorize", "vectors", "bulk-get", "--index-name", "decisions", ...ids.flatMap((id) => ["--ids", id])]),
};
const deps = { db: asD1(new DatabaseSync(join(dir, "db.sqlite"))), ai: createAi({ run }), index: createTitleIndex(index), now: () => new Date(), askLimit: { allows: async () => true } };
const every = SERVICES.map((s) => s.id);

/** What's wrong for certain. */
function problems(s, want) {
	const names = s.picks.map((p) => searchable(p.title.name)), all = [...s.picks.map((p) => p.title), ...s.more.flatMap((g) => g.titles)], out = [];
	if (!s.byAi) out.push("the AI didn't answer");
	if (want.first && names[0] !== searchable(want.first)) out.push(`first is ${s.picks[0]?.title.name ?? "nothing"}, not ${want.first}`);
	for (const t of want.has ?? []) if (!names.includes(searchable(t))) out.push(`no ${t}`);
	for (const t of all) if (want.never?.(t)) out.push(`has ${t.name}`);
	if (!want.first && !want.has && !s.picks.length) out.push("no matches");
	if (s.more.length < 2) out.push(`${s.more.length} rows`);
	return out;
}

const work = QUESTIONS.filter(([q]) => !word || q.toLowerCase().includes(word.toLowerCase())).flatMap((x) => Array.from({ length: times }, () => x));
const quiet = { error: console.error, warn: console.warn, log: console.log }, noise = [];
console.error = console.warn = (m) => noise.push(m);
console.log = (m) => { if (!String(m).startsWith("{")) quiet.log(m); };
const results = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
	for (let x = work.shift(); x; x = work.shift()) {
		const [q, want = {}] = x, began = performance.now();
		const s = await suggest(deps, q, want.services ?? every, crypto.randomUUID()), ms = performance.now() - began;
		results.push({ q, s, ms, bad: problems(s, want) });
	}
}));
rmSync(dir, { recursive: true, force: true });

for (const r of results.sort((a, b) => a.q.localeCompare(b.q))) {
	console.log(`\n${r.bad.length ? "BAD " : "ok  "} "${r.q.slice(0, 110)}" ${Math.round(r.ms / 1000)}s${r.bad.length ? `  << ${r.bad.join("; ")}` : ""}`);
	if (flag("--show") || r.bad.length) {
		console.log(`     ${r.s.picks.map((p) => `${p.title.name} [${p.fit}]`).join(", ") || "(none)"}${r.s.missing ? `  missing: ${r.s.missing.name}` : ""}${r.s.off.length ? `  off: ${r.s.off.map((t) => t.name).join(", ")}` : ""}`);
		for (const g of r.s.more) console.log(`     == ${g.heading}: ${g.titles.map((t) => t.name).join(", ")}`);
	}
}
const titles = results.reduce((n, r) => n + r.s.picks.length + r.s.more.reduce((m, g) => m + g.titles.length, 0), 0), ms = results.map((r) => r.ms).sort((a, b) => a - b);
console.log(`\nfind-eval: ${results.filter((r) => !r.bad.length).length} of ${results.length} right; ${titles} titles in ${results.reduce((n, r) => n + r.s.more.length, 0)} rows; typically ${Math.round(ms[ms.length >> 1] / 1000)}s, slowest ${Math.round(ms.at(-1) / 1000)}s`);
if (limited) console.log(`asked again after the account's limit: ${limited}`);
if (noise.length) console.log(`warnings: ${[...new Set(noise.map((m) => String(m).slice(0, 160)))].join("\n  ")}`);
