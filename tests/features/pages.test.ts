import { describe, expect, it } from "vitest";
import { chosenServices, SERVICES } from "../../src/shared/services.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";
import { readFileSync } from "node:fs";

describe("pages", () => {
	it("My services keeps the ones switched on, and nothing it doesn't know", async () => {
		const { deps } = createTestDeps();
		const res = await (await client(deps)).post("/services", new URLSearchParams([["on", "stan"], ["on", "tubi"], ["on", "kayo"], ["on", "evil; Path=/x"]]));
		expect(res.headers.get("Set-Cookie")).toMatch(/^services=stan\.tubi; /);
		expect(chosenServices(null)).toEqual(SERVICES.map((s) => s.id));
		expect(chosenServices("")).toEqual([]);
	});

	it("tells a page's script when the pass has run out, and sends a browser to the check", async () => {
		const c = await client(createTestDeps().deps, { pass: false });
		const post = (mode: string) => c.send("/services", { method: "POST", body: "on=stan", headers: { "Sec-Fetch-Mode": mode } });
		expect((await post("cors")).status).toBe(401);
		expect((await post("navigate")).headers.get("Location")).toBe("/check?next=%2F");
	});

	it("Browse goes on past a hundred pages", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("7", "First Page")]);
		expect(await (await client(deps)).text("/browse?page=101")).not.toContain("First Page");
	});

	it("a title's page looks for its trailer on YouTube", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("7", "Fast & Loud", { releaseYear: 1999 })]);
		expect(await (await client(deps)).text("/title/7")).toContain('href="https://www.youtube.com/results?search_query=Fast+%26+Loud+1999+official+trailer"');
	});

	it("Home says what to do with every service off", async () => {
		const { deps } = createTestDeps();
		expect(await (await client(deps, { services: "" })).text("/")).toContain("Choose your services");
	});

	it("Browse pages through a genre, and reads an address it doesn't know as Movies", async () => {
		const { deps } = createTestDeps();
		await keep(deps, Array.from({ length: 50 }, (_, i) => show(String(i + 1), `Laugh ${i + 1}`)));
		const c = await client(deps);
		const first = await c.text("/browse?genre=comedy");
		expect(first.match(/class="card"/g)).toHaveLength(48);
		expect(first).toContain('href="/browse?genre=comedy&amp;page=2"');
		expect((await c.text("/browse?genre=comedy&page=2")).match(/class="card"/g)).toHaveLength(2);
		expect((await c.get("/browse?kind=nope&genre=constructor&sort=x&page=-3")).status).toBe(200);
	});

	it("a title's page puts your services first and the others apart", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("7", "The Dish", { genres: genres("drama"), streamingOptions: { au: [option("stan"), option("binge"), option("mubi")] } })]);
		const page = await (await client(deps, { services: "stan" })).text("/title/7");
		expect(page).toMatch(/Included with your services[\s\S]*Watch on Stan[\s\S]*Also on another service[\s\S]*Binge/);
		expect(page).not.toMatch(/mubi/i);
		expect(page).toContain('rel="noopener noreferrer"');
		expect((await (await client(deps)).get("/title/404")).status).toBe(404);
	});

	it("posters come straight from the film API, the only other site the page may show pictures from", async () => {
		const { deps } = createTestDeps();
		await keep(deps, [show("7", "The Dish")]);
		const res = await (await client(deps)).get("/browse");
		expect(res.headers.get("Content-Security-Policy")).toContain("img-src 'self' data: https://cdn.movieofthenight.com;");
		expect(await res.text()).toContain('src="https://cdn.movieofthenight.com/poster/360.jpg"');
	});

	it("every service has its colour, and is one the film API lists", () => {
		const ids = new Set(SERVICES.map((s) => s.id)), css = readFileSync("public/services.css", "utf8");
		for (const s of SERVICES) expect(s.ask).toMatch(new RegExp(`^${s.id}\\.(subscription|free)$`));
		for (const id of ids) expect(css).toContain(`.s-${id}{--c:`);
	});

	it("credits the film API on every page, with its link", async () => {
		const { deps } = createTestDeps();
		for (const path of ["/", "/browse", "/about"]) expect(await (await client(deps)).text(path)).toContain('href="https://www.movieofthenight.com/about/api"');
	});
});
