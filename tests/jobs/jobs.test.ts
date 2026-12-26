import { describe, expect, it } from "vitest";
import { listCards } from "../../src/features/catalogue/catalogue-repository.ts";
import { fillCatalogue, MOST_A_NIGHT, spare } from "../../src/jobs/fill-catalogue.ts";
import { indexTitles } from "../../src/jobs/index-titles.ts";
import { lastGoodRun, runJob } from "../../src/jobs/job-runs.ts";
import { mix, REFRESH_REQUESTS, refreshCatalogue } from "../../src/jobs/refresh-catalogue.ts";
import { createTestDeps, NOW } from "../helpers/fakes.ts";
import { keep, option, show } from "../helpers/titles.ts";

const page = (shows: unknown[], changes: unknown[] = [], next: string | null = null) => ({ shows, changes, next });
const arrived = (showId: string) => ({ showId, service: { id: "netflix" }, streamingOptionType: "subscription", timestamp: NOW.getTime() / 1000 - 3600 });

describe("the nightly refresh", () => {
	it("adds what's new, takes away what has gone, and sets the week's popular ones", async () => {
		const { deps, films } = createTestDeps();
		await keep(deps, [show("1", "Going")]);
		films.pages = { new: [page([show("2", "Fresh")], [arrived("2")])], removed: [page([show("1", "Going", { streamingOptions: { au: [] } })])], movie: [page([show("2", "Fresh"), show("3", "Hot")])] };
		await runJob(deps, "refresh-catalogue", refreshCatalogue);
		const now = { services: ["netflix"], now: NOW, limit: 9 };
		expect((await listCards(deps.db, { ...now, hot: true })).map((t) => t.name)).toEqual(["Fresh", "Hot"]);
		expect((await listCards(deps.db, { ...now, arrivedSince: "2026-12-20" })).map((t) => t.name)).toEqual(["Fresh"]);
		expect(await lastGoodRun(deps.db, "refresh-catalogue")).toEqual(NOW);
	});

	it("carries on past a step that fails, then says so and asks for the same days again", async () => {
		const { deps, films } = createTestDeps();
		films.down.add("new");
		films.pages = { movie: [page([show("3", "Hot")])] };
		await expect(runJob(deps, "refresh-catalogue", refreshCatalogue)).rejects.toThrow("1 steps");
		expect(await listCards(deps.db, { services: ["netflix"], now: NOW, hot: true, limit: 9 })).toHaveLength(1);
		expect(await lastGoodRun(deps.db, "refresh-catalogue")).toBeNull();
	});

	it("stays inside a month's requests", async () => {
		const { deps, films } = createTestDeps();
		const endless = () => Array.from({ length: 50 }, () => page([], [], "more"));
		films.pages = { new: endless(), removed: endless(), expiring: endless(), movie: endless(), series: endless() };
		await refreshCatalogue(deps);
		expect(films.calls.length).toBe(REFRESH_REQUESTS);
		expect(films.calls.length * 31).toBeLessThan(1000);
	});

	it("deals lists out in turn", () => {
		expect(mix([["a", "b", "c"], ["1"]])).toEqual(["a", "1", "b", "c"]);
		expect(mix([])).toEqual([]);
	});
});

describe("filling in the catalogue", () => {
	const OLD_FILMS = "popularity_alltime movie", OLD_SHOWS = "popularity_alltime series";
	/** Late in the month, when nothing needs keeping for later nights. */
	const LAST_NIGHT = new Date("2027-01-31T16:30:00.000Z");
	const listed = async (deps: Parameters<typeof fillCatalogue>[0]) => (await listCards(deps.db, { services: ["netflix"], now: NOW, limit: 9 })).map((t) => t.name);

	it("carries on from where each list stopped, and does nothing once they've all ended", async () => {
		const { deps, films, fake } = createTestDeps();
		fake.now = LAST_NIGHT;
		films.remaining = 21;
		films.pages = { [`${OLD_SHOWS} start`]: [page([show("7", "Old Show")], [], "s2")], [`${OLD_SHOWS} s2`]: [page([show("8", "Older Show")])] };
		await fillCatalogue(deps);
		expect(films.calls).toEqual([`${OLD_SHOWS} start`]);
		films.remaining = 100;
		await fillCatalogue(deps);
		expect(films.calls.slice(1)).toEqual([`${OLD_SHOWS} s2`, `${OLD_FILMS} 1250:31249`, "popularity_1year movie 25370366:200", "popularity_1year series 8889089:163"]);
		expect(await listed(deps)).toEqual(["Old Show", "Older Show"]);
		expect(await fillCatalogue(deps)).toMatchObject({ requests: 0, listsLeft: 0 });
	});

	it("leaves every refresh still to come this month its requests", () => {
		expect(spare(null, LAST_NIGHT)).toBe(0);
		expect(spare(34, new Date("2026-12-27T16:30:00Z"))).toBe(0);
		expect(spare(50, LAST_NIGHT)).toBe(30);
		let left = 1000;
		for (let day = 1; day <= 31; day++) {
			left -= REFRESH_REQUESTS;
			expect(left).toBeGreaterThanOrEqual(20);
			const used = spare(left, new Date(Date.UTC(2027, 0, day, 16, 30)));
			expect(used).toBeLessThanOrEqual(MOST_A_NIGHT);
			left -= used;
		}
		expect(left).toBe(20);
	});

	it("keeps going with the other lists when one fails, and asks for the same page again next time", async () => {
		const { deps, films, fake } = createTestDeps();
		fake.now = LAST_NIGHT;
		films.remaining = 30;
		films.down.add(`${OLD_SHOWS} start`);
		films.pages = { [`${OLD_FILMS} 1250:31249`]: [page([show("9", "Old Film")])] };
		await expect(fillCatalogue(deps)).rejects.toThrow("1 lists stopped early");
		expect(await listed(deps)).toEqual(["Old Film"]);
		films.down.clear();
		await fillCatalogue(deps);
		expect(films.calls.filter((c) => c === `${OLD_SHOWS} start`)).toHaveLength(2);
	});

	it("never makes a title less popular than another list had it", async () => {
		const { deps, films, fake } = createTestDeps();
		await keep(deps, [show("1", "Loved")]);
		await deps.db.prepare("UPDATE titles SET rank = 5").run();
		fake.now = LAST_NIGHT;
		films.remaining = 22;
		films.pages = { [`${OLD_SHOWS} start`]: [page([])], [`${OLD_FILMS} 1250:31249`]: [page([show("1", "Loved")])] };
		await fillCatalogue(deps);
		expect(await deps.db.prepare("SELECT rank FROM titles").first("rank")).toBe(5);
	});
});

describe("the search index", () => {
	it("takes titles that are due, once, and again when a description changes", async () => {
		const { deps, index } = createTestDeps();
		await keep(deps, [show("1", "One"), show("2", "Two", { streamingOptions: { au: [option("stan")] } })]);
		await indexTitles(deps);
		await indexTitles(deps);
		expect(index.saved.map((t) => t.id)).toEqual(["1", "2"]);
		await keep(deps, [show("1", "One", { overview: "Changed." })]);
		await indexTitles(deps);
		expect(index.saved).toHaveLength(3);
	});
});
