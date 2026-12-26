import { describe, expect, it } from "vitest";
import { directMatches } from "../../src/features/find/find-service.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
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
		ai.answers = [READ, { picks: [{ n: 1, why: "Warm <b>and</b> silly." }, { n: 1, why: "Again." }, { n: 99, why: "Made up." }] }];
		const page = await answer(await (await client(deps)).postJson("/api/suggest", { q: "something cosy" }));
		expect(page).toContain("One for tonight");
		expect(page).toContain("Paddington 2");
		expect(page).toContain("Warm &lt;b&gt;and&lt;/b&gt; silly.");
		expect(page).not.toMatch(/Made up|Again/);
	});

	it("only ever offers children what's listed for families", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["5", "1", "2"];
		ai.answers = [{ ...READ, kids: true, genres: ["comedy"] }, { picks: [{ n: 1, why: "Good for all." }] }];
		await (await client(deps)).postJson("/api/suggest", { q: "a comedy for the kids" });
		expect(ai.list).toContain("1. Paddington 2");
		expect(ai.list).not.toMatch(/Saw|Funny Girl/);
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
			ai.answers = [{ ...READ, means, similar: ["Funny Girl", "Not A Real Film"] }, { picks: [{ n: 2, why: "Like it." }] }];
			return answer(await (await client(deps, { services })).postJson("/api/suggest", { q: "bloke wakes up chained in a bathroom" }));
		};
		const page = await ask("netflix", { name: "SAW!", year: 2010 });
		expect(page.indexOf("/title/5")).toBeGreaterThan(-1);
		expect(page.indexOf("/title/5")).toBeLessThan(page.indexOf("Like it."));
		expect(ai.list).toMatch(/1\. Saw[\s\S]*2\. Funny Girl/);
		const without = await ask("stan", { name: "Saw", year: 2010 });
		expect(without).toContain("That sounds like <strong>Saw</strong>, but we can't find it on your services.");
		expect(without).not.toContain("/title/5");
		expect(page).not.toContain("That sounds like");
	});

	it("with two readings that disagree, lists both titles and forces neither", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		ai.answers = [{ ...READ, means: { name: "Saw", year: 2010 } }, { picks: [{ n: 2, why: "Fits every detail." }] }, { ...READ, means: { name: "Notting Hill", year: 2010 } }];
		const page = await answer(await (await client(deps)).postJson("/api/suggest", { q: "bookshop bloke meets a film star" }));
		expect(ai.list).toMatch(/1\. Saw[\s\S]*2\. Notting Hill/);
		expect(page).toContain("Notting Hill");
		expect(page).not.toContain("Saw");
	});

	it("goes on with one reading when the other fails", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, catalogue());
		ai.answers = [{ ...READ, means: { name: "Amelie", year: null } }, { picks: [{ n: 1, why: "Charming." }] }, new Error("ran out of words")];
		expect(await answer(await (await client(deps)).postJson("/api/suggest", { q: "french waitress fixes everyone's life" }))).toContain("/title/3");
	});

	it("someone named in a description limits it to what they're in", async () => {
		const { deps, ai, index } = createTestDeps();
		await keep(deps, catalogue());
		index.near = ["1", "5"];
		const c = await client(deps);
		const listed = async (person: string, kids: boolean) => {
			ai.asked = [];
			ai.answers = [{ ...READ, person, kids }, { picks: [{ n: 1, why: "Yes." }] }];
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
		ai.answers = [READ, { picks: [{ n: 1, why: "Yes." }] }];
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
