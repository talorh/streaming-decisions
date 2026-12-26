import { describe, expect, it } from "vitest";
import { listCards } from "../../src/features/catalogue/catalogue-repository.ts";
import { indexTitles } from "../../src/jobs/index-titles.ts";
import { lastGoodRun, runJob } from "../../src/jobs/job-runs.ts";
import { mix, refreshCatalogue } from "../../src/jobs/refresh-catalogue.ts";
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
		expect(films.calls.length).toBeLessThanOrEqual(24);
		expect(films.calls.length * 31).toBeLessThan(1000);
	});

	it("deals lists out in turn", () => {
		expect(mix([["a", "b", "c"], ["1"]])).toEqual(["a", "1", "b", "c"]);
		expect(mix([])).toEqual([]);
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
