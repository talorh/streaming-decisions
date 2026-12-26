import { describe, expect, it } from "vitest";
import { SPORTS } from "../../src/features/sport/sport-data.ts";
import { chosenServices, SERVICES, USUAL } from "../../src/shared/services.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";
import { readFileSync } from "node:fs";

describe("pages", () => {
	it("My services keeps the ones switched on, and nothing it doesn't know", async () => {
		const { deps } = createTestDeps();
		const res = await (await client(deps)).post("/services", new URLSearchParams([["on", "stan"], ["on", "kayo"], ["on", "evil; Path=/x"]]));
		expect(res.headers.get("Set-Cookie")).toMatch(/^services=stan\.kayo; /);
		expect(chosenServices(null)).toEqual(USUAL);
		expect(chosenServices("")).toEqual([]);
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
		await keep(deps, [show("7", "The Dish", { genres: genres("drama"), streamingOptions: { au: [option("stan"), option("mubi")] } })]);
		const page = await (await client(deps, { services: "stan" })).text("/title/7");
		expect(page).toMatch(/On your services[\s\S]*Watch on Stan[\s\S]*Also on another service[\s\S]*MUBI/);
		expect(page).toContain('rel="noopener noreferrer"');
		expect((await (await client(deps)).get("/title/404")).status).toBe(404);
	});

	it("a picture is fetched once, then kept", async () => {
		const { deps, fake } = createTestDeps();
		await keep(deps, [show("7", "The Dish")]);
		const c = await client(deps);
		for (let i = 0; i < 2; i++) expect((await c.get("/img/poster/7")).headers.get("Content-Type")).toBe("image/jpeg");
		expect(fake.fetched).toEqual(["https://cdn.movieofthenight.com/poster/360.jpg"]);
		for (const bad of ["/img/poster/8", "/img/secret/7", "/img/poster/..%2F7"]) expect((await c.get(bad)).status).toBe(404);
	});

	it("every sport is on services the site knows, and every service has its colour", () => {
		const ids = new Set(SERVICES.map((s) => s.id)), css = readFileSync("public/services.css", "utf8");
		for (const s of SPORTS) for (const x of s.shown) expect(ids).toContain(x.service);
		for (const id of ids) expect(css).toContain(`.s-${id}{--c:`);
	});

	it("credits the film API on every page, with its link", async () => {
		const { deps } = createTestDeps();
		for (const path of ["/", "/browse", "/sport", "/about"]) expect(await (await client(deps)).text(path)).toContain('href="https://www.movieofthenight.com/about/api"');
	});
});
