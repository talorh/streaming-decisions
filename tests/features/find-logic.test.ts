import { describe, expect, it } from "vitest";
import { SITE_A_DAY } from "../../src/features/find/ask-service.ts";
import { childrenWatching } from "../../src/features/find/children.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps, Rounds } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const READ = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, meaning: "A story." };
const ask = async (deps: Parameters<typeof client>[0], q: string) => ((await (await (await client(deps)).postJson("/api/suggest", { q })).json()) as { data: { html: string } }).data.html;
const means = (name: string, year: number | null = null) => ({ ...READ, means: { name, year } });

describe("who's watching", () => {
	it("knows young children from teenagers, grown ups and children who aren't there", () => {
		for (const q of ["something for the kids", "a film my 7 year old will like", "ages 5 and 9 year olds", "toddler friendly", "our 4-year-old and Nan", "the little ones are up"]) expect([q, childrenWatching(q)]).toEqual([q, true]);
		for (const q of ["my 15 year old loves horror", "Nan is an 80 year old", "something scary once the kids are in bed", "date night without the kids", "no kids tonight", "the children are asleep", "a 10 year old whisky heist"]) expect([q, childrenWatching(q)]).toEqual([q, q.includes("whisky")]);
	});

	it("a film about children isn't one for children, unless the AI says they're watching", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Clown In The Sewer", { genres: genres("horror") })]);
		ai.answers = [means("Clown In The Sewer"), { picks: [{ n: 1, fit: 95, why: "That one." }] }];
		expect(await ask(deps, "kids fight a clown in the sewer")).toContain("/title/1");
		ai.asked = [];
		ai.answers = [{ ...means("Clown In The Sewer"), kids: true }, { picks: [] }];
		const page = await ask(deps, "the kids want the one with the clown in the sewer");
		expect(page).not.toContain("/title/1");
		expect(page).not.toContain("we can't find it on your services");
	});
});

describe("the order and the reasons", () => {
	it("puts a better match above a sequel, and always marks the title that's meant as the best", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Swing"), show("2", "Swing 2"), show("3", "Closer Still", { cast: ["Another"], directors: ["Else"] })]);
		const list = (id: string) => Number(ai.list.match(new RegExp(`(\\d+)\\. ${id}`))?.[1]);
		ai.answers = [{ ...means("Swing"), similar: ["Closer Still"] }, { picks: [{ n: 3, fit: 88, why: "Close." }, { n: 1, fit: 55, why: "Hmm." }] }];
		const page = await ask(deps, "the one with the swing");
		expect(list("Closer Still")).toBe(3);
		expect([...page.matchAll(/title\/(\d)"/g)].map((m) => m[1])).toEqual(["1", "3", "2"]);
		expect(page).toMatch(/Spot on[\s\S]*Swing/);
	});

	it("doesn't take a film with the same name from another era for the one that's meant", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Trapped", { releaseYear: 1930 })]);
		ai.answers = [means("Trapped", 2004), { picks: [] }];
		expect(await ask(deps, "wakes up chained in a bathroom")).toContain("we can't find it on your services");
	});

	it("leaves out the title they want more like", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Swing"), show("2", "Swing 2")]);
		ai.answers = [{ ...READ, like: { name: "Swing", year: null }, similar: ["Swing"] }, { picks: [{ n: 1, fit: 90, why: "Same again." }] }];
		await ask(deps, "something like Swing");
		expect(ai.list).toContain("1. Swing 2");
		expect(ai.list).not.toMatch(/\d\. Swing \(/);
	});

	it("shows the nearest titles when the AI only ever searches, and keeps the good picks beside a broken one", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Swing")]);
		const again = { look: [{ genre: "comedy" }] };
		ai.answers = [READ, new Rounds([again, again, again])];
		expect(await ask(deps, "a laugh")).toContain("/title/1");
		ai.answers = [READ, { picks: [{ n: "?" }, { n: 1, fit: 90, why: "Good fun." }] }];
		expect(await ask(deps, "a laugh")).toContain("Good fun.");
	});
});

describe("the day's limits", () => {
	it("someone past their own limit doesn't use up everyone else's", async () => {
		const { deps, ai } = createTestDeps();
		ai.answers = [READ, { picks: [] }];
		const greedy = await client(deps);
		for (let i = 0; i < SITE_A_DAY + 5; i++) await greedy.postJson("/api/suggest", { q: "anything" });
		expect((await (await client(deps)).postJson("/api/suggest", { q: "anything" })).status).toBe(200);
	});
});

describe("a series stays together", () => {
	const swing = (id: string, name: string, releaseYear: number, service = "netflix") => show(id, name, { releaseYear, streamingOptions: { au: [option(service)] } });
	const other = { cast: ["Another"], directors: ["Else"] };
	const asks = async (deps: Parameters<typeof client>[0], q: string, services = "netflix") => ((await (await (await client(deps, { services })).postJson("/api/suggest", { q })).json()) as { data: { html: string } }).data.html;
	const shown = (page: string) => [...page.matchAll(/class="pick" href="\/title\/(\d+)"/g)].map((m) => m[1]);
	const picking = (list: () => string, wanted: Array<[string, number]>) => ({ picks: wanted.map(([name, fit]) => ({ n: Number(list().match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]), fit, why: "Good." })) });

	it("adds the first film when the AI only picks the second, but not one it scored low or one the question rules out", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [swing("1", "Swing", 1996), swing("2", "Swing 2", 2025)]);
		const go = async (read: object, wanted: Array<[string, number]>) => {
			ai.asked = [];
			ai.answers = [{ ...READ, similar: ["Swing 2", "Swing"], ...read }, () => picking(() => ai.list, wanted)];
			return shown(await asks(deps, "golf movie comedy"));
		};
		expect(await go({}, [["Swing 2", 95]])).toEqual(["2", "1"]);
		expect(await go({}, [["Swing 2", 95], ["Swing", 20]])).toEqual(["2"]);
		expect(await go({ min_year: 2020 }, [["Swing 2", 95]])).toEqual(["2"]);
		expect(await go({ like: { name: "Swing", year: 1996 } }, [["Swing 2", 95]])).toEqual(["2"]);
		expect(await go({}, [["Swing 2", 55]])).toEqual(["2"]);
	});

	it("never pushes out the AI's own picks", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [swing("1", "Swing", 1996), swing("2", "Swing 2", 2025), ...["A", "B", "C", "D"].map((n, i) => show(String(i + 3), `Other ${n}`, other))]);
		ai.answers = [{ ...READ, similar: ["Swing 2", "Other A", "Other B", "Other C", "Other D"] }, () => picking(() => ai.list, [["Swing 2", 95], ["Other A", 90], ["Other B", 80], ["Other C", 75], ["Other D", 60]])];
		expect(shown(await asks(deps, "golf movie comedy"))).toEqual(["2", "3", "4", "5", "6"]);
	});

	it("says when another in the series is on a service that's switched off", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [swing("1", "Swing", 1996, "binge"), swing("2", "Swing 2", 2025)]);
		ai.answers = [{ ...READ, similar: ["Swing 2"] }, () => picking(() => ai.list, [["Swing 2", 95]])];
		const page = await asks(deps, "golf movie comedy");
		expect(shown(page)).toEqual(["2"]);
		expect(page).toMatch(/href="\/title\/1">Swing<\/a> \(1996\) is on Binge/);
		ai.asked = [];
		expect(await asks(deps, "golf movie comedy", "netflix.binge")).not.toContain("switched off");
	});
});
