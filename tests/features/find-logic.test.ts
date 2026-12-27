import { describe, expect, it } from "vitest";
import { A_HOME_A_DAY, SITE_A_DAY } from "../../src/features/find/ask-service.ts";
import { childrenMentioned, childrenWatching } from "../../src/features/find/children.ts";
import { readQuestion } from "../../src/features/find/read-question.ts";
import { seriesOf } from "../../src/features/catalogue/search-repository.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps, Rounds } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const READ = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, meaning: "A story." };
const ask = async (deps: Parameters<typeof client>[0], q: string) => ((await (await (await client(deps)).postJson("/api/suggest", { q })).json()) as { data: { html: string } }).data.html;
const means = (name: string, year: number | null = null) => ({ ...READ, means: { name, year } });

describe("who's watching", () => {
	it("knows young children from teenagers, grown ups and children who aren't there", () => {
		for (const q of ["something for the kids", "a film my 7 year old will like", "ages 5 and 9 year olds", "toddler friendly", "our 4-year-old and Nan", "the little ones are up", "my 9yo and me", "5 y/o who loves trucks", "my son is 8 and loves dinosaurs", "daughter turning 6", "my son, he’s 9", "scary film for my daughter, she’s 7", "for kids aged 5, 7 and 9 years old"]) expect([q, childrenWatching(q)]).toEqual([q, true]);
		for (const q of ["my 15 year old loves horror", "Nan is an 80 year old", "something scary once the kids are in bed", "date night without the kids", "no kids tonight", "the children are asleep", "a 10 year old whisky heist", "my son is 17", "she's 40 and loves a romance", "the sequel is 2 hours", "a comedy where she's 8 months pregnant", "a romance where he is 10 years older than her", "thriller where he's 5 days from retirement"]) expect([q, childrenWatching(q)]).toEqual([q, q.includes("whisky")]);
	});

	it("knows after bedtime from before it", () => {
		for (const q of ["for me and the missus after the kids go to bed", "once we've put the kids to bed", "when the kids are finally asleep", "for after the kids' bedtime", "when the kids have gone to bed", "once the little ones fall asleep", "now the kids are down"]) expect([q, childrenWatching(q), childrenMentioned(q)]).toEqual([q, false, false]);
		for (const q of ["something before the kids go to bed", "calm, for the kids before bed", "for when the kids calm down", "after dinner with the kids, then they go to bed", "after school for the kids"]) expect([q, childrenWatching(q)]).toEqual([q, true]);
	});

	it("isn't held up by a long run of digits", () => {
		const began = performance.now();
		for (const q of ["1".repeat(1000), "1 ".repeat(500), `1${" ".repeat(998)}`, "he's ".repeat(200), "after the kids ".repeat(66), "once the kids to to to ".repeat(43)]) childrenWatching(q);
		expect(performance.now() - began).toBeLessThan(200);
	});

	it("a film about children isn't one for children, unless the AI says they're watching", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Clown In The Sewer", { genres: genres("horror") })]);
		ai.answers = [means("Clown In The Sewer"), { picks: [{ title: 1, fit: 95, why: "That one." }] }];
		expect(await ask(deps, "kids fight a clown in the sewer")).toContain("/title/1");
		ai.asked = [];
		ai.answers = [{ ...means("Clown In The Sewer"), kids: true }, { picks: [] }];
		const page = await ask(deps, "the kids want the one with the clown in the sewer");
		expect(page).not.toContain("/title/1");
		expect(page).not.toContain("we can't find it on your services");
	});
});

describe("two readings together", () => {
	const both = async (a: object, b: object, question = "anything") => {
		const { deps } = createTestDeps(), left = [{ ...READ, ...a }, { ...READ, ...b }];
		return (await readQuestion({ ...deps, ai: { ...deps.ai, json: async () => left.shift() } }, question)).filters;
	};
	it("one reading's children count only when the question mentions any", async () => {
		const ring = { means: { name: "Ring Quest", year: 2003 } };
		expect((await both({ ...ring, kids: true }, ring)).kids).toBe(false);
		expect((await both({ ...ring, kids: true }, { ...ring, kids: true })).kids).toBe(true);
		expect((await both({ kids: true }, {})).kids).toBe(false);
		expect((await both({ ...ring, kids: true }, ring, "my 6 year old wants the one with the ring")).kids).toBe(true);
	});
	it("goes by the first two of three, so one that never comes back costs nothing", async () => {
		const { deps } = createTestDeps(), saw = { ...READ, means: { name: "Saw", year: 2004 } };
		const said = [new Promise(() => undefined), Promise.resolve(saw), Promise.resolve(saw)];
		const began = Date.now(), read = await readQuestion({ ...deps, ai: { ...deps.ai, json: () => said.shift() ?? Promise.reject(new Error("asked too often")) } }, "anything");
		expect([read.sure, read.filters.means?.name]).toEqual([true, "Saw"]);
		expect(Date.now() - began).toBeLessThan(1000);
	});
	it("doesn't rule out what the other reading says they asked for", async () => {
		expect((await both({ genres: ["horror"] }, { avoid: ["horror", "war"] })).avoid).toEqual(["war"]);
		expect((await both({ genres: ["comedy", "romance"] }, { avoid: ["romance"] })).avoid).toEqual(["romance"]);
		expect((await both({ avoid: ["horror"] }, { genres: ["horror"] })).avoid).toEqual([]);
	});
});

describe("the order and the reasons", () => {
	it("puts a better match above a sequel, and always marks the title that's meant as the best", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Swing"), show("2", "Swing 2"), show("3", "Closer Still", { cast: ["Another"], directors: ["Else"] })]);
		const list = (id: string) => Number(ai.list.match(new RegExp(`(\\d+)\\. ${id}`))?.[1]);
		ai.answers = [{ ...means("Swing"), similar: ["Closer Still"] }, { picks: [{ title: 3, fit: 88, why: "Close." }, { title: 1, fit: 55, why: "Hmm." }] }];
		const page = await ask(deps, "the one with the swing");
		expect(list("Closer Still")).toBe(3);
		expect([...page.matchAll(/title\/(\d)"/g)].map((m) => m[1])).toEqual(["1", "3", "2"]);
		expect(page).toMatch(/Spot on[\s\S]*Swing/);
	});

	it("leaves the same star's other films to the rows below when it knows the one that's quoted", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Swing"), show("2", "School Days")]);
		ai.answers = [{ ...means("Swing"), similar: ["School Days"] }, { picks: [{ title: 1, fit: 95, why: "That one." }, { title: 2, fit: 80, why: "Same star." }] }];
		const page = await ask(deps, "a line from it");
		expect([...page.matchAll(/class="pick" href="\/title\/(\d)"/g)].map((m) => m[1])).toEqual(["1"]);
		// One reading is enough when the picks agree with it.
		ai.asked = [];
		ai.answers = [{ ...means("Swing"), similar: ["School Days"] }, { picks: [{ title: 1, fit: 95, why: "That one." }, { title: 2, fit: 80, why: "Same star." }] }, READ];
		expect(await ask(deps, "a line from it")).not.toContain('class="pick" href="/title/2"');
	});

	it("says where the title that's meant is when it's on a service that's switched off", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Trapped", { releaseYear: 2004, streamingOptions: { au: [option("binge")] } })]);
		ai.answers = [means("Trapped", 2004), { picks: [] }];
		const page = await (await (await client(deps, { services: "netflix" })).postJson("/api/suggest", { q: "wakes up chained in a bathroom" })).text();
		expect(page).toMatch(/That sounds like <a href=\\"\/title\/1\\">Trapped<\/a> \(2004\), which is on Binge\. You have that switched off\./);
	});

	it("doesn't say a series is missing when its films are the matches", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Harry Potter and the Stone")]);
		ai.answers = [{ ...means("Harry Potter"), similar: ["Harry Potter and the Stone"] }, { picks: [{ title: 1, fit: 95, why: "That one." }] }];
		const page = await ask(deps, "yer a wizard");
		expect(page).toContain("/title/1");
		expect(page).not.toContain("That sounds like");
	});

	it("still says the first film is missing when a sequel is the match", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("2", "Trapped II", { releaseYear: 2005 })]);
		ai.answers = [{ ...means("Trapped", 2004), similar: ["Trapped II"] }, { picks: [{ title: 1, fit: 60, why: "Close." }] }];
		expect(await ask(deps, "wakes up chained in a bathroom")).toContain("we can't find it on your services");
	});

	it("keeps the sequel the AI picked, not only the oldest ones", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, ["Boxer", "Boxer II", "Boxer III", "Boxer IV"].map((n, i) => show(String(i + 1), n, { releaseYear: 1980 + i })));
		const number = (name: string) => Number(ai.list.match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]);
		ai.answers = [means("Boxer IV", 1983), () => ({ picks: [{ title: number("Boxer IV"), fit: 98, why: "That one." }, { title: number("Boxer III"), fit: 85, why: "The one before." }] })];
		const page = await ask(deps, "fights the russian");
		expect([...page.matchAll(/class="pick" href="\/title\/(\d)"/g)].map((m) => m[1]).slice(0, 2)).toEqual(["4", "3"]);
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
		ai.answers = [{ ...READ, like: { name: "Swing", year: null }, similar: ["Swing"] }, { picks: [{ title: 1, fit: 90, why: "Same again." }] }];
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
		ai.answers = [READ, { picks: [{ title: "?" }, { title: 1, fit: 90, why: "Good fun." }] }];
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
	const picking = (list: () => string, wanted: Array<[string, number]>) => ({ picks: wanted.map(([name, fit]) => ({ title: Number(list().match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]), fit, why: "Good." })) });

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

	it("knows a series by the first part of its names, when it shares people", async () => {
		const { deps } = createTestDeps();
		const wizard = { cast: ["Dan"], directors: ["Chris"] };
		await keep(deps, [show("1", "Harry Potter and the Goblet", wizard), show("2", "Harry Potter and the Stone", wizard), show("3", "Harry Potter: A Quiz", other),
			show("4", "Mission: Impossible", { cast: ["Tom"] }), show("5", "Mission: Impossible - Fallout", { cast: ["Tom"] }), show("6", "Missionary Man", { cast: ["Tom"] }),
			show("7", "Snow White and the Hunter", { cast: ["Kris"] }), show("8", "Snowed In", { cast: ["Kris"] })]);
		const series = async (id: string, name: string) => (await seriesOf(deps.db, id, name)).sort();
		expect(await series("1", "Harry Potter and the Goblet")).toEqual(["2"]);
		expect(await series("5", "Mission: Impossible - Fallout")).toEqual(["4"]);
		expect(await series("4", "Mission: Impossible")).toEqual(["5"]);
		expect(await series("7", "Snow White and the Hunter")).toEqual([]);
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

describe("a day's suggestions", () => {
	it("one address can't use everyone's by taking new passes, and its address isn't kept", async () => {
		const { deps } = createTestDeps();
		const ask = async (ip: string) => (await (await client(deps)).send("/api/suggest", { method: "POST", body: JSON.stringify({ q: "something funny" }), headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip } })).status;
		// The same home: only the end of an IPv6 address changes.
		for (let i = 0; i < A_HOME_A_DAY; i++) expect(await ask(`2001:db8:1:2::${i.toString(16)}`)).toBe(200);
		expect(await ask("2001:db8:1:2::ffff")).toBe(429);
		expect(await ask("2001:db8:1:3::1")).toBe(200);
		const kept = await deps.db.prepare("SELECT who FROM ai_usage").all<{ who: string }>();
		expect(kept.results.map((r) => r.who).join(" ")).not.toContain("2001");
	});
});
