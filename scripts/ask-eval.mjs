// Measures how well a Workers AI model reads what people type in Find (src/features/find/ask-prompts.ts): jokes and
// quotes with a known answer, and plain wishes that aren't about one title. Run it before changing the prompt or model.
//   node --no-warnings scripts/ask-eval.mjs [<model>[:think][,...]]     the site's by default, thinking as the site has it
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { filtersSchema, READ } from "../src/features/find/ask-prompts.ts";
import { jsonIn, MODEL, answerOf, thinking } from "../src/platform/workers-ai.ts";
import { searchable } from "../src/shared/words.ts";

/** [what they type, the title it means (null: none), a check on the rest] */
const QUESTIONS = [
	["pro golfer eats peices of shit for breakfast", "Happy Gilmore"], ["reader needs t t today junior", "Billy Madison"], ["water distribution engineer dominates college football", "The Waterboy"],
	["Dad's new remote skips the boring bits of his life", "Click"], ["She forgets him every night, so he wins her over again every morning", "50 First Dates"], ["tell him he's dreamin", "The Castle"],
	["shark ruins long weekend, mayor in denial", "Jaws"], ["that's not a knife", "Crocodile Dundee"], ["eight year old left home alone injures two tradies", "Home Alone"], ["kid sees dead people", "The Sixth Sense"],
	["chemistry teacher starts a side business in an RV", "Breaking Bad"], ["wedding singer gets dumped at the altar, wins girl on a plane with Billy Idol", "The Wedding Singer"], ["pig wins sheepdog trial", "Babe"],
	["old man ties balloons to his house to avoid the nursing home", "Up"], ["weatherman stuck in small town on repeat", "Groundhog Day"],
	["I'll have what she's having", "When Harry Met Sally..."], ["you're gonna need a bigger boat", "Jaws"], ["yer a wizard harry", "Harry Potter and the Philosopher's Stone"], ["accountant hides money in prison library, crawls through sewer", "The Shawshank Redemption"],
	["dentist's fish ends up in Sydney, dad swims over", "Finding Nemo"], ["toy cowboy jealous of new spaceman", "Toy Story"], ["drag queens drive a bus to alice springs", "The Adventures of Priscilla, Queen of the Desert"], ["bogan family fights airport", "The Castle"],
	["paper company boss thinks he's hilarious", "The Office"], ["nanny is actually dad in a dress", "Mrs. Doubtfire"], ["unemployed bloke adopts a kid to impress his girlfriend", "Big Daddy"], ["mermaids and pirates, johnny depp drunk the whole time", "Pirates of the Caribbean: On Stranger Tides"],
	["Long week. Want a film for just the two of us, something warm and a bit funny with people falling in love, not too long, nothing with superheroes, and preferably British", null, (f) => f.kind === "movie" && f.genres.includes("romance") && !f.kids && f.skills.includes("mood")],
	["My 5 year old and 9 year old are staying, they love animals and get scared easily, needs to be under 90 minutes so they get to bed", null, (f) => f.kids && f.max_minutes === 90],
	["that show where the guy from the office US is a CIA analyst", "Tom Clancy's Jack Ryan"],
	["we need a new crime series to binge, finished Broadchurch", null, (f) => f.kind === "series" && f.skills.includes("series")], ["failed hockey player turns golf pro", "Happy Gilmore"],
	["something funny for tonight", null], ["A clever murder mystery", null, (f) => f.genres.length > 0],
	["Something silly like Happy Gilmore", null, (f) => /happy gilmore/i.test(f.like?.name ?? "")], ["An Adam Sandler movie the kids can watch", null, (f) => f.kids && /sandler/i.test(f.person ?? "")],
	["We've got my parents over plus two teenagers, nothing gory or too rude, under two hours, maybe a bit of an adventure and it can't be animated because everyone is sick of cartoons", null, (f) => f.max_minutes === 120 && f.avoid.includes("animation") && f.avoid.includes("horror") && !f.kids && f.skills.includes("family")],
];
const AT_ONCE = 14, run = promisify(execFile), env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: "aedc13c6c38a9b3b87360001281eadd0" };

async function ask(model, think, [q, title, check]) {
	const started = performance.now();
	const body = { messages: [{ role: "system", content: READ }, { role: "user", content: q }], temperature: 0.3, ...thinking(model, think, 500) };
	try {
		const { stdout } = await run("npx", ["cf", "ai", "run", model, "--body", JSON.stringify(body)], { env, timeout: 45_000, maxBuffer: 1 << 26 });
		const out = JSON.parse(stdout.slice(stdout.indexOf("{"))), said = answerOf(out.result ?? out);
		const f = filtersSchema.parse(typeof said === "string" ? jsonIn(said) : said);
		const right = title === null ? f.means === null && (!check || check(f)) : searchable(f.means?.name ?? "") === searchable(title);
		return { q, right, ms: performance.now() - started, got: right ? "" : JSON.stringify({ means: f.means?.name, similar: f.similar.slice(0, 3), kids: f.kids, person: f.person, max: f.max_minutes, avoid: f.avoid, genres: f.genres, like: f.like?.name, skills: f.skills }) };
	} catch (err) {
		return { q, right: false, ms: performance.now() - started, got: `failed: ${String(err.stderr || err.message).trim().slice(-200)}` };
	}
}

const models = (process.argv[2] ?? `${MODEL}:think`).split(",").map((m) => m.split(":"));
const work = models.flatMap(([model, think]) => QUESTIONS.map((question) => ({ key: [model, think].filter(Boolean).join(":"), go: () => ask(model, think === "think", question) })));
const results = {};
await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let w = work.shift(); w; w = work.shift()) (results[w.key] ??= []).push(await w.go()); }));
for (const [key, all] of Object.entries(results)) {
	const ms = all.map((r) => r.ms).sort((a, b) => a - b);
	console.log(`\n${key}: ${all.filter((r) => r.right).length} of ${all.length} right, typically ${Math.round(ms[ms.length >> 1] / 100) / 10}s, slowest ${Math.round(ms.at(-1) / 100) / 10}s`);
	for (const r of all.filter((x) => !x.right)) console.log(`  missed "${r.q.slice(0, 60)}" ${r.got}`);
}
