import { describe, expect, it } from "vitest";
import { listCards, saveArrivals, saveHot } from "../../src/features/catalogue/catalogue-repository.ts";
import { toArrivals, toTitle } from "../../src/features/catalogue/from-api.ts";
import { saveJudged } from "../../src/features/catalogue/title-repository.ts";
import { homeRows } from "../../src/features/home/home-service.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps, NOW } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const inDays = (n: number) => Math.floor(NOW.getTime() / 1000) + n * 86_400;

describe("the catalogue", () => {
	it("keeps only what's included with a service: never rent, buy, an add-on or a service it doesn't know", () => {
		const t = toTitle(show("1", "A", { streamingOptions: { au: [option("apple", "rent"), option("prime", "addon"), option("hulu"), option("abciview", "free"), option("stan")] } }));
		expect(t?.offers.map((o) => o.service)).toEqual(["abciview", "stan"]);
	});

	it("takes a service's longest-lasting offer, and no link that isn't https", () => {
		const t = toTitle(show("1", "A", { streamingOptions: { au: [option("binge", "subscription", { expiresOn: inDays(2) }), option("binge", "subscription", { expiresOn: inDays(9) }), option("stan", "subscription", { link: "javascript:alert(1)" })] } }));
		expect(t?.offers).toEqual([{ service: "binge", link: "https://example.com/binge", expiresAt: new Date(inDays(9) * 1000).toISOString() }]);
	});

	it("shows only titles on services that are switched on and haven't left", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("1", "On Netflix"), show("2", "On Stan", { streamingOptions: { au: [option("stan")] } }), show("3", "Left", { streamingOptions: { au: [option("netflix", "subscription", { expiresOn: inDays(-1) })] } })]);
		const names = async (services: string[]) => (await listCards(deps.db, { services, now: NOW, limit: 10 })).map((t) => t.name);
		expect(await names(["netflix"])).toEqual(["On Netflix"]);
		expect(await names(["stan", "netflix"])).toEqual(["On Netflix", "On Stan"]);
		expect(await names([])).toEqual([]);
	});

	it("filters and sorts together", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("1", "Long", { runtime: 200 }), show("2", "Scary", { genres: genres("comedy", "horror") }), show("3", "Old", { releaseYear: 1980 }), show("4", "Good", { rating: 70 }), show("5", "Best", { rating: 90 })]);
		const found = await listCards(deps.db, { services: ["netflix"], now: NOW, kind: "movie", genres: ["comedy"], without: ["horror"], maxMinutes: 120, minYear: 2000, sort: "rated", limit: 10 });
		expect(found.map((t) => t.name)).toEqual(["Best", "Good"]);
	});

	it("saving a title again replaces its offers and keeps its popularity", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("1", "First"), show("2", "Second")]);
		const again = toTitle(show("1", "First", { streamingOptions: { au: [option("stan")] } }));
		const { saveTitles } = await import("../../src/features/catalogue/catalogue-repository.ts");
		await saveTitles(deps.db, again ? [again] : [], NOW);
		expect((await listCards(deps.db, { services: ["netflix", "stan"], now: NOW, limit: 9 })).map((t) => [t.name, t.services])).toEqual([["First", ["stan"]], ["Second", ["netflix"]]]);
	});

	it("only calls a title leaving when it's leaving every service that's on", async () => {
		const { deps } = createTestDeps();
		const soon = option("netflix", "subscription", { expiresOn: inDays(3) });
		await keep(deps, [show("1", "Going", { streamingOptions: { au: [soon] } }), show("2", "Staying on Stan", { streamingOptions: { au: [soon, option("stan")] } })]);
		const leaving = async (services: string[]) => (await listCards(deps.db, { services, now: NOW, leavingBy: new Date(inDays(14) * 1000).toISOString(), limit: 9 })).map((t) => t.name);
		expect(await leaving(["netflix", "stan"])).toEqual(["Going"]);
		expect(await leaving(["netflix"])).toEqual(["Going", "Staying on Stan"]);
	});

	it("fills Home's rows, leaves out thin ones, and picks a hero with a picture", async () => {
		const { deps } = createTestDeps();
		await keep(deps, ["1", "2", "3", "4", "5"].map((id) => show(id, `Title ${id}`)));
		await saveHot(deps.db, ["3", "1", "2", "5", "4"]);
		await saveArrivals(deps.db, toArrivals(["1", "2", "99"].map((showId) => ({ showId, service: { id: "netflix" }, streamingOptionType: "subscription", timestamp: inDays(-1) }))));
		const home = await homeRows(deps, ["netflix"]);
		expect(home.rows.find((r) => r.name === "Popular this week")?.cards.map((t) => t.id)).toEqual(["3", "1", "2", "5", "4"]);
		expect(home.rows.map((r) => r.name)).not.toContain("New on your services");
		expect(home.hero?.wide).toContain("/wide/");
	});

	it("escapes whatever a title is called", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("1", '<script>alert("x")</script>', { overview: "<img src=x onerror=alert(1)>", cast: ["<b>Bob</b>"] })]);
		const c = await client(deps);
		for (const path of ["/browse", "/title/1", "/find?q=script"]) {
			const page = await c.text(path);
			expect(page).toContain("&lt;script&gt;");
			expect(page).not.toMatch(/<script>alert|<img src=x|<b>Bob/);
		}
	});
});

describe("a listing that isn't right", () => {
	it("loses only what's wrong with it", () => {
		const t = toTitle(show("1", "Two\nLines", { overview: "1. Fine\n2. Fine", streamingOptions: { au: [option("binge", "subscription", { expiresOn: 1e18 }), option("netflix")] } }));
		expect(t).toMatchObject({ name: "Two Lines", overview: "1. Fine 2. Fine", offers: [{ service: "netflix" }] });
		expect(toArrivals([{ showId: "1", service: { id: "netflix" }, streamingOptionType: "subscription", timestamp: 1e18 }])).toEqual([]);
	});
	it("is judged for children again when its story changes", async () => {
		const { deps } = createTestDeps();
		const kids = async () => (await deps.db.prepare("SELECT for_kids FROM titles WHERE id = '1'").first<number | null>("for_kids"));
		await keep(deps, [show("1", "Bear")]);
		await saveJudged(deps.db, ["1"], ["1"]);
		await keep(deps, [show("1", "Bear")]);
		expect(await kids()).toBe(1);
		await keep(deps, [show("1", "Bear", { overview: "Now it's a horror story." })]);
		expect(await kids()).toBeNull();
	});
});
