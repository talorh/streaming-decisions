import { describe, expect, it } from "vitest";
import { directMatches } from "../../src/features/find/find-service.ts";
import { saveJudged } from "../../src/features/catalogue/title-repository.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps, Rounds } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const ON = ["netflix", "stan"];
const READ = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, meaning: "A story." };
const catalogue = () => [
	show("1", "Funny Girl", { cast: ["Barbra Streisand"] }), show("2", "Paddington 2", { genres: genres("family", "comedy"), cast: ["Hugh Grant"], runtime: 103 }),
	show("3", "Amélie", { cast: ["Audrey Tautou"] }), show("4", "Notting Hill", { cast: ["Hugh Grant"], streamingOptions: { au: [option("stan")] } }), show("5", "Saw", { genres: genres("horror") }),
];
const answer = async (res: Response) => ((await res.json()) as { data: { html: string } }).data.html;

describe("searching for something by name", () => {
	it("finds titles by part of their name, whatever the accents, case and punctuation", async () => {
		const { deps } = createTestDeps();
		await keep(deps, catalogue());
		for (const q of ["amelie", "AMÉLIE!", "Amelie"]) expect((await directMatches(deps, q, ON))?.titles.map((t) => t.id)).toEqual(["3"]);
		expect((await directMatches(deps, "padding", ON))?.titles.map((t) => t.id)).toEqual(["2"]);
	});

	it("finds everything someone is in, on the services that are on", async () => {
		const { deps } = createTestDeps();
		await keep(deps, catalogue());
		expect(await directMatches(deps, "hugh grant", ON)).toMatchObject({ person: "Hugh Grant", titles: [{ id: "2" }, { id: "4" }] });
		expect(await directMatches(deps, "hugh grant", ["binge"])).toMatchObject({ person: "Hugh Grant", titles: [] });
	});

	it("says what's on services that are switched off, and answers someone's films without the AI", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [...catalogue(), show("6", "Paddington", { cast: ["Hugh Grant"], streamingOptions: { au: [option("binge")] } }), show("7", "Hugh's Show", { showType: "series", cast: ["Hugh Grant"] })]);
		const page = async (q: string, services = "netflix") => (await client(deps, { services })).text(`/find?q=${encodeURIComponent(q)}`);
		expect(await page("paddington")).toMatch(/title\/2"[\s\S]*On services you have switched off[\s\S]*title\/6"[\s\S]*on Binge/);
		expect(await page("amelie", "binge")).toMatch(/Nothing called “amelie”[\s\S]*switched off[\s\S]*title\/3"/);
		expect(await page("paddington", "netflix.binge")).not.toContain("switched off");
		const films = await page("Hugh Grant movies");
		expect(films).toContain("Hugh Grant on your services");
		expect(films).toContain("/title/2");
		expect(films).not.toContain("/title/7");
		// What's on another service too isn't "switched off", however many come first.
		await keep(deps, Array.from({ length: 30 }, (_, i) => show(String(100 + i), `Winter ${i}`, { rating: 90, streamingOptions: { au: [option("netflix"), option("binge")] } })));
		expect(await page("winter")).not.toContain("switched off");
		// Words that describe go to the AI, even when a film that's off has that name, and so does what nobody's in.
		await keep(deps, [show("8", "Scary Movie", { streamingOptions: { au: [option("binge")] } }), show("9", "Finding Nemo", { cast: ["Nobody"], streamingOptions: { au: [option("binge")] } }), show("10", "Quiet Days", { cast: ["Miyari Nemoto"] })]);
		expect(await page("scary movie")).toContain("data-ask");
		expect(await page("Hugh Grant shows", "stan")).toContain("data-ask");
		expect(await page("nemo")).toMatch(/switched off[\s\S]*title\/9"/);
	});

	it("tells a description from a name", async () => {
		const { deps } = createTestDeps();
		await keep(deps, catalogue());
		expect((await directMatches(deps, "funny girl", ON))?.titles.map((t) => t.id)).toEqual(["1"]);
		for (const q of ["something funny for the kids", "a funny movie", "a heist that goes wrong and nobody trusts each other at all"]) expect(await directMatches(deps, q, ON)).toBeNull();
	});

	it("asks for suggestions from the page when it's a description, and not when it's a name", async () => {
		const { deps } = createTestDeps();
		await keep(deps, catalogue());
		const c = await client(deps);
		expect(await c.text("/find?q=something+funny+tonight")).toContain('data-ask="something funny tonight"');
		expect(await c.text("/find?q=paddington")).not.toContain("data-ask");
		expect(await c.text("/find?q=paddington&ask=1")).toContain('data-ask="paddington"');
	});
});

describe("suggestions", () => {
	it("shows the AI's picks with its reasons, and only ones on the list it was given", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["2", "1"];
		ai.answers = [READ, { picks: [{ title: 1, why: "Warm <b>and</b> silly." }, { title: 1, why: "Again." }, { title: 99, why: "Made up." }] }];
		const page = await answer(await (await client(deps)).postJson("/api/suggest", { q: "something cosy" }));
		expect(page).toContain("Best match<");
		expect(page).toContain("Paddington 2");
		expect(page).toContain("Warm &lt;b&gt;and&lt;/b&gt; silly.");
		expect(page).not.toMatch(/Made up|Again/);
	});

	it("only ever offers children what's listed for families", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["5", "1", "2"];
		ai.answers = [{ ...READ, kids: true, genres: ["comedy"] }, { picks: [{ title: 1, why: "Good for all." }] }];
		await (await client(deps)).postJson("/api/suggest", { q: "a comedy for the kids" });
		expect(ai.list).toContain("1. Paddington 2");
		expect(ai.list).not.toMatch(/Saw|Funny Girl/);
	});

	it("never offers children a grown up cartoon, or one nobody has judged", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, [show("60", "Blue Pups", { genres: genres("animation") }), show("61", "Rude Town", { genres: genres("animation") }), show("62", "New Cartoon", { genres: genres("animation") })]);
		await saveJudged(deps.db, ["60", "61"], ["60"]);
		index.near = ["60", "61", "62"];
		ai.answers = [{ ...READ, kids: true, similar: ["Rude Town"] }, { picks: [{ title: 1, why: "Yes." }] }];
		await (await client(deps)).postJson("/api/suggest", { q: "a cartoon for the kids" });
		expect(ai.list).toContain("1. Blue Pups");
		expect(ai.list).not.toMatch(/Rude Town|New Cartoon/);
	});

	it("keeps to family titles for children even when the AI can't read the question", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["5", "1", "2"];
		for (const q of ["something scary for the kids", "a film my 7 year old will like"]) {
			ai.answers = [];
			const page = await answer(await (await client(deps)).postJson("/api/suggest", { q }));
			expect(page).toContain("Paddington 2");
			expect(page).not.toMatch(/Saw|Funny Girl/);
		}
	});

	it("puts the title a joke or a quote is about first, even when the AI passes over it, and only on a service that's on", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("90", "Saw", { releaseYear: 1930 }), ...catalogue()]);
		const ask = async (services: string, means: unknown) => {
			ai.asked = [];
			ai.answers = [{ ...READ, means, similar: ["Funny Girl", "Not A Real Film"] }, { picks: [{ title: 2, why: "Like it." }] }];
			return answer(await (await client(deps, { services })).postJson("/api/suggest", { q: "bloke wakes up chained in a bathroom" }));
		};
		const page = await ask("netflix", { name: "SAW!", year: 2010 });
		expect(page.indexOf("/title/5")).toBeGreaterThan(-1);
		expect(page.indexOf("/title/5")).toBeLessThan(page.indexOf("Like it."));
		expect(ai.list).toMatch(/1\. Saw \(film, 2010[\s\S]*\d\. Funny Girl/);
		const without = await ask("stan", { name: "Saw", year: 2010 });
		expect(without).toContain('That sounds like <a href="/title/5">Saw</a> (2010), which is on Netflix. You have that switched off.');
		expect(without).not.toContain('class="pick" href="/title/5"');
		expect(page).not.toContain("That sounds like");
	});

	it("follows the title that's meant with its sequels, even when the AI passes over them", async () => {
		const { deps, ai } = createTestDeps();
		const sandler = { cast: ["Adam Sandler"] };
		await keep(deps, [show("20", "Happy Gilmore 2", { ...sandler, releaseYear: 2025 }), show("21", "Happy Gilmore", { ...sandler, releaseYear: 1996 }), show("22", "Happy Gilmore Golf Special", { cast: ["Someone Else"], directors: ["Another"] }), ...catalogue()]);
		const ask = async (name: string, services = "netflix") => {
			ai.asked = [];
			ai.answers = [{ ...READ, means: { name, year: null } }, { picks: [{ title: 1, why: "The one you mean." }] }];
			const page = await answer(await (await client(deps, { services })).postJson("/api/suggest", { q: "failed hockey player turns golf pro" }));
			return [...page.matchAll(/class="pick" href="\/title\/(\d+)"/g)].map((m) => m[1]);
		};
		expect(await ask("Happy Gilmore")).toEqual(["21", "20"]);
		expect(await ask("Happy Gilmore 2")).toEqual(["20", "21"]);
		expect(await ask("Saw")).toEqual(["5"]);
	});

	it("uses the skill for the kind of question: its advice, and what it knows to look for", async () => {
		const { deps, ai } = createTestDeps();
		const by = (name: string) => ({ cast: [name], directors: ["Nobody Else"], genres: genres("drama") });
		await keep(deps, [show("30", "Golf Mad", by("Adam Sandler")), show("31", "School Mad", by("Adam Sandler")), show("32", "Unrelated", by("Someone"))]);
		const list = async (reading: object, q = "a question") => {
			ai.asked = [];
			ai.answers = [{ ...READ, ...reading }, { picks: [{ title: 1, why: "Yes." }] }];
			await (await client(deps)).postJson("/api/suggest", { q });
			return ai.list;
		};
		expect(await list({ means: { name: "Golf Mad", year: null } })).toMatch(/then its sequels and prequels[\s\S]*1\. Golf Mad[\s\S]*2\. School Mad/);
		expect(await list({ like: { name: "Golf Mad", year: null } })).toMatch(/Leave the named title itself out[\s\S]*School Mad/);
		expect(await list({ skills: ["mood", "nonsense"] })).toContain("how it leaves them feeling");
		expect(await list({}, "a film for the kids")).toContain("The youngest one decides");
		expect((await list({ kids: true, person: "Adam Sandler", skills: ["mood", "series"] })).match(/Advice for this kind/g)).toHaveLength(2);
	});

	it("ranks matches by how well they fit, and leaves out ones that hardly do", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, ["40", "41", "42"].map((id) => show(id, `Film ${id}`, { cast: [`Actor ${id}`], directors: [`Director ${id}`] })));
		index.near = ["40", "41", "42"];
		ai.answers = [READ, { picks: [{ title: 1, fit: 60, why: "Half of it." }, { title: 2, fit: 96, why: "All of it." }, { title: 3, fit: 20, why: "Same star only." }] }];
		const page = await answer(await (await client(deps)).postJson("/api/suggest", { q: "a film about something" }));
		expect(page).toMatch(/Best matches[\s\S]*Spot on[\s\S]*All of it\.[\s\S]*Partly matches[\s\S]*Half of it\./);
		expect(page).not.toContain("Same star only");
	});

	it("copes with long words and long names", async () => {
		const { deps, ai } = createTestDeps();
		const long = "Birdman or The Extraordinarily Unexpected Virtue of Ignorance";
		await keep(deps, [show("50", long), show("51", `${long} 2`)]);
		const visitor = await client(deps);
		expect(await (await visitor.get(`/find?q=${encodeURIComponent(long)}`)).text()).toContain("/title/50");
		ai.answers = [{ ...READ, means: { name: long, year: null } }, { picks: [{ title: 1, fit: 95, why: "That's the one." }] }];
		expect(await answer(await visitor.postJson("/api/suggest", { q: "the long one about an actor" }))).toMatch(/title\/50[\s\S]*title\/51/);
	});

	it("lets the AI search for more, by title, person, story and genre, then pick from what it found", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["2"];
		ai.answers = [{ ...READ, genres: ["horror"] }, new Rounds([{ look: [{ person: "Hugh Grant" }, { title: "Amelie" }] }, { look: [{ genre: "comedy" }, { about: "a kind bear" }] }, { picks: [{ title: 3, why: "Bookshop romance." }] }])];
		const page = await answer(await (await client(deps)).postJson("/api/suggest", { q: "something british" }));
		expect(ai.list).toMatch(/person "Hugh Grant": numbers [\d, ]+\ntitle "Amelie": numbers \d/);
		expect(ai.list).toContain("No more searching");
		expect(page).toContain("Bookshop romance.");
	});

	it("keeps the AI's own searches to services that are on and, for children, to family titles", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		const everything = { look: [{ title: "Saw" }, { person: "Hugh Grant" }, { genre: "horror" }, { title: "Funny Girl" }] };
		for (const [services, q, never] of [["netflix", "something for the kids", /\d\. (Saw|Funny Girl|Notting Hill)/], ["stan", "something british", /\d\. (Saw|Paddington|Funny Girl)/]] as const) {
			ai.asked = [];
			ai.answers = [READ, new Rounds([everything, everything, { picks: [] }])];
			await (await client(deps, { services })).postJson("/api/suggest", { q });
			expect(ai.list).toContain("Your searches:");
			expect(ai.list).not.toMatch(never);
		}
	});

	it("still answers when a search fails or the AI never stops searching", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		ai.embedDown = true;
		const again = { look: [{ about: "anything" }] };
		ai.answers = [READ, new Rounds([again, again, again, again])];
		expect((await (await client(deps)).postJson("/api/suggest", { q: "something funny" })).status).toBe(200);
		expect(ai.asked.length).toBe(6);
	});

	it("with two readings that disagree, lists both titles and forces neither", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		ai.answers = [{ ...READ, means: { name: "Saw", year: 2010 } }, { picks: [{ title: 2, why: "Fits every detail." }] }, { ...READ, means: { name: "Notting Hill", year: 2010 } }];
		const page = await answer(await (await client(deps)).postJson("/api/suggest", { q: "bookshop bloke meets a film star" }));
		expect(ai.list).toMatch(/1\. Saw[\s\S]*2\. Notting Hill/);
		expect(page).toContain("Notting Hill");
		expect(page).not.toContain("Saw");
	});

	it("goes on with one reading when the other fails", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		ai.answers = [{ ...READ, means: { name: "Amelie", year: null } }, { picks: [{ title: 1, why: "Charming." }] }, new Error("ran out of words")];
		expect(await answer(await (await client(deps)).postJson("/api/suggest", { q: "french waitress fixes everyone's life" }))).toContain("/title/3");
	});

	it("someone named in a description limits it to what they're in", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["1", "5"];
		const c = await client(deps);
		const listed = async (person: string, kids: boolean) => {
			ai.asked = [];
			ai.answers = [{ ...READ, person, kids }, { picks: [{ title: 1, why: "Yes." }] }];
			await c.postJson("/api/suggest", { q: `something with ${person}` });
			return ai.list;
		};
		expect(await listed("Hugh Grant", false)).toMatch(/1\. Paddington 2[\s\S]*2\. Notting Hill/);
		expect(await listed("Hugh Grant", false)).not.toContain("Funny Girl");
		expect(await listed("Hugh Grant", true)).not.toContain("Notting Hill");
		expect(await listed("Nobody Known", false)).toContain("Funny Girl");
	});

	it("keeps to a service that's on", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["4", "1"];
		ai.answers = [READ, { picks: [{ title: 1, why: "Yes." }] }];
		await (await client(deps, { services: "stan" })).postJson("/api/suggest", { q: "something romantic" });
		expect(ai.list).toContain("1. Notting Hill");
		expect(ai.list).not.toContain("Funny Girl");
	});

	it("still answers with the AI down, the index down, or its answer unreadable", async () => {
		for (const [answers, embedDown] of [[[], false], [[], true], [[READ], true], [["nonsense", { picks: "no" }], false]] as Array<[unknown[], boolean]>) {
			const { deps, ai, index } = createTestDeps();
			await keep(deps, catalogue());
			index.near = ["1"];
			Object.assign(ai, { answers, embedDown });
			expect(await answer(await (await client(deps)).postJson("/api/suggest", { q: "something funny" }))).toContain("Close matches");
		}
	});

	it("says so when nothing fits", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		ai.answers = [READ, { picks: [] }];
		expect(await answer(await (await client(deps)).postJson("/api/suggest", { q: "a silent western" }))).toContain("Nothing quite fits");
	});

	it("stops at the day's limits, a minute's limit and a question that's too long", async () => {
		const { deps, fake } = createTestDeps();
		await deps.db.prepare("INSERT INTO ai_usage (day, who, uses) VALUES ('2026-12-26', 'site', 300)").run();
		const c = await client(deps);
		expect((await c.postJson("/api/suggest", { q: "something funny" })).status).toBe(429);
		expect((await c.postJson("/api/suggest", { q: "x".repeat(1001) })).status).toBe(400);
		fake.allowed = false;
		expect((await c.postJson("/api/suggest", { q: "something funny" })).status).toBe(429);
	});
});
