import { describe, expect, it } from "vitest";
import { listCards } from "../../src/features/catalogue/catalogue-repository.ts";
import { fillCatalogue, MOST_A_NIGHT, spare } from "../../src/jobs/fill-catalogue.ts";
import { indexTitles } from "../../src/jobs/index-titles.ts";
import { judgeTitles } from "../../src/jobs/judge-titles.ts";
import { runJob } from "../../src/jobs/job-runs.ts";
import { mix, REFRESH_REQUESTS, refreshCatalogue } from "../../src/jobs/refresh-catalogue.ts";
import { createTestDeps, NOW } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const page = (shows: unknown[], changes: unknown[] = [], next: string | null = null) => ({ shows, changes, next });
const arrived = (showId: string) => ({ showId, service: { id: "netflix" }, streamingOptionType: "subscription", timestamp: NOW.getTime() / 1000 - 3600 });

const run = (deps: Parameters<typeof refreshCatalogue>[0]) => deps.db.prepare("SELECT ok, ran_at FROM job_runs WHERE job = 'refresh-catalogue'").first();

describe("the nightly refresh", () => {
	it("adds what's new, takes away what has gone, and sets the week's popular ones", async () => {
		const { deps, films } = createTestDeps();
		await keep(deps, [show("1", "Going")]);
		films.pages = { new: [page([show("2", "Fresh")], [arrived("2")])], removed: [page([show("1", "Going", { streamingOptions: { au: [] } })])], movie: [page([show("2", "Fresh"), show("3", "Hot")])] };
		await runJob(deps, "refresh-catalogue", refreshCatalogue);
		const now = { services: ["netflix"], now: NOW, limit: 9 };
		expect((await listCards(deps.db, { ...now, hot: true })).map((t) => t.name)).toEqual(["Fresh", "Hot"]);
		expect((await listCards(deps.db, { ...now, arrivedSince: "2026-12-20" })).map((t) => t.name)).toEqual(["Fresh"]);
		expect(await run(deps)).toEqual({ ok: 1, ran_at: NOW.toISOString() });
	});

	it("carries on past a step that fails, then says so and asks for the same days again", async () => {
		const { deps, films } = createTestDeps();
		films.down.add("new");
		films.pages = { movie: [page([show("3", "Hot")])] };
		await expect(runJob(deps, "refresh-catalogue", refreshCatalogue)).rejects.toThrow("1 steps");
		expect(await listCards(deps.db, { services: ["netflix"], now: NOW, hot: true, limit: 9 })).toHaveLength(1);
		expect(await run(deps)).toMatchObject({ ok: 0 });
	});

	it("loses no change on a busy day: the next night carries on from where it stopped", async () => {
		const { deps, films, fake } = createTestDeps();
		films.pages = { new: Array.from({ length: 12 }, (_, i) => page([], [], `n${i + 1}`)) };
		await refreshCatalogue(deps);
		const asked = () => films.asked.filter((a) => a.kind === "new");
		const first = asked().length;
		expect(asked()[0]).toMatchObject({ from: "2026-12-25T19:00:00.000Z", cursor: null });
		fake.now = new Date(NOW.getTime() + 86_400_000);
		films.pages = {};
		await refreshCatalogue(deps);
		expect(asked()[first]).toMatchObject({ from: "2026-12-25T19:00:00.000Z", cursor: `n${first}` });
		await refreshCatalogue(deps);
		// All caught up: from then on it asks from the last run, an hour over.
		expect(asked()[first + 1]).toMatchObject({ from: "2026-12-26T23:00:00.000Z", cursor: null });
	});

	it("looks for what has gone first, as showing it is worse than missing something new", async () => {
		const { deps, films } = createTestDeps();
		await refreshCatalogue(deps);
		expect(films.calls[0]).toBe("removed");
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
		films.remaining = 6;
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
		expect(spare(50, LAST_NIGHT)).toBe(45);
		let left = 1000;
		for (let day = 1; day <= 31; day++) {
			left -= REFRESH_REQUESTS;
			expect(left).toBeGreaterThanOrEqual(5);
			const used = spare(left, new Date(Date.UTC(2027, 0, day, 16, 30)));
			expect(used).toBeLessThanOrEqual(MOST_A_NIGHT);
			left -= used;
		}
		expect(left).toBe(5);
	});

	it("keeps going with the other lists when one fails, and asks for the same page again next time", async () => {
		const { deps, films, fake } = createTestDeps();
		fake.now = LAST_NIGHT;
		films.remaining = 15;
		films.down.add(`${OLD_SHOWS} start`);
		films.pages = { [`${OLD_FILMS} 1250:31249`]: [page([show("9", "Old Film")])] };
		await expect(fillCatalogue(deps)).rejects.toThrow("1 lists stopped early");
		expect(await listed(deps)).toEqual(["Old Film"]);
		films.down.clear();
		await fillCatalogue(deps);
		expect(films.calls.filter((c) => c === `${OLD_SHOWS} start`)).toHaveLength(2);
	});

	it("first catches up on changes the refresh couldn't get to", async () => {
		const { deps, films, fake } = createTestDeps();
		fake.now = LAST_NIGHT;
		films.remaining = 7;
		await deps.db.prepare("UPDATE change_progress SET since = '2027-01-30T00:00:00.000Z', cursor = 'half' WHERE kind = 'removed'").run();
		await fillCatalogue(deps);
		expect(films.asked).toEqual([{ kind: "removed", from: "2027-01-30T00:00:00.000Z", cursor: "half" }]);
		expect(films.calls).toHaveLength(2);
	});

	it("never makes a title less popular than another list had it", async () => {
		const { deps, films, fake } = createTestDeps();
		await keep(deps, [show("1", "Loved")]);
		await deps.db.prepare("UPDATE titles SET rank = 5").run();
		fake.now = LAST_NIGHT;
		films.remaining = 7;
		films.pages = { [`${OLD_SHOWS} start`]: [page([])], [`${OLD_FILMS} 1250:31249`]: [page([show("1", "Loved")])] };
		await fillCatalogue(deps);
		expect(await deps.db.prepare("SELECT rank FROM titles").first("rank")).toBe(5);
	});
});

describe("judging what's fine for children", () => {
	it("asks once about each family or animated title, and again only about a batch that failed", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [show("1", "Blue Pups", { genres: genres("animation") }), show("2", "Rude Town", { genres: genres("animation") }), show("3", "Office Drama", { genres: genres("drama") })]);
		await expect(judgeTitles(deps)).rejects.toThrow("weren't judged");
		ai.judged = { fine: [1, 99] };
		expect(await judgeTitles(deps)).toEqual({ judged: 2, fine: 1 });
		expect(await judgeTitles(deps)).toEqual({ judged: 0, fine: 0 });
		const { results } = await deps.db.prepare("SELECT for_kids FROM titles ORDER BY id").all();
		expect(results.map((r) => r["for_kids"])).toEqual([1, 0, null]);
	});
});

describe("the search index", () => {
	it("takes a big load in few saves, as the index refuses many small ones", async () => {
		const { deps, index } = createTestDeps();
		await keep(deps, Array.from({ length: 1100 }, (_, i) => show(String(i + 1), `Title ${i + 1}`)));
		await indexTitles(deps);
		expect(index.saved).toHaveLength(1100);
		expect(index.saves).toBeLessThanOrEqual(3);
	});

	it("clears out many titles that have gone, and still takes new ones when it can't", async () => {
		const { deps, index } = createTestDeps();
		const some = (au: unknown[]) => Array.from({ length: 250 }, (_, i) => show(String(i + 1), `Title ${i + 1}`, { streamingOptions: { au } }));
		await keep(deps, some([option("netflix")]));
		await indexTitles(deps);
		await keep(deps, [...some([]), show("999", "New One")]);
		index.down = true;
		await expect(indexTitles(deps)).rejects.toThrow("search index");
		expect(index.saved.at(-1)?.id).toBe("999");
		index.down = false;
		expect(await indexTitles(deps)).toEqual({ indexed: 0, removed: 250 });
	});

	it("takes titles that are due, once, and again when a description changes", async () => {
		const { deps, index } = createTestDeps();
		await keep(deps, [show("1", "One"), show("2", "Two", { streamingOptions: { au: [option("stan")] } })]);
		await indexTitles(deps);
		await indexTitles(deps);
		expect(index.saved.map((t) => t.id)).toEqual(["1", "2"]);
		await keep(deps, [show("1", "One", { overview: "Changed." })]);
		await indexTitles(deps);
		expect(index.saved).toHaveLength(3);
		// Off every service, it comes out; back on one, it goes in again.
		await keep(deps, [show("1", "One", { overview: "Changed.", streamingOptions: { au: [] } })]);
		await indexTitles(deps);
		await indexTitles(deps);
		expect(index.removed).toEqual(["1"]);
		await keep(deps, [show("1", "One", { overview: "Changed." })]);
		await indexTitles(deps);
		expect(index.saved).toHaveLength(4);
	});
});
