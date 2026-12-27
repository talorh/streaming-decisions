import { describe, expect, it } from "vitest";
import { buildRouter } from "../../src/app/routes.ts";
import { client, cookieOf, ORIGIN } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { handleRequest } from "../../src/app/handle-request.ts";
import { safeNext } from "../../src/features/check/check-routes.ts";

describe("the front door", () => {
	it("lets nobody reach any route without a pass", async () => {
		const { deps } = createTestDeps();
		const c = await client(deps, { pass: false });
		const routes = buildRouter().list();
		expect(routes.length).toBeGreaterThan(7);
		for (const r of routes) {
			const path = r.path.replace(":picture", "poster").replace(":id", "1");
			const res = await c.send(path, r.method === "POST" ? { method: "POST", body: "{}" } : {});
			if (/^\/(api|img)\//.test(path)) expect([path, res.status]).toEqual([path, 401]);
			else expect([path, res.status, res.headers.get("Location")?.startsWith("/check?next=")]).toEqual([path, 303, true]);
		}
	});

	it("gives a pass once Turnstile is happy, and goes back to the page asked for", async () => {
		const { deps } = createTestDeps();
		const res = await (await client(deps, { pass: false })).post("/check", { "cf-turnstile-response": "token", next: "/browse?genre=comedy" });
		expect([res.status, res.headers.get("Location")]).toEqual([303, "/browse?genre=comedy"]);
		const set = res.headers.get("Set-Cookie") ?? "";
		expect(set).toMatch(/^__Host-pass=.*HttpOnly; Secure; SameSite=Lax$/);
		const next = await handleRequest(new Request(`${ORIGIN}/about`, { headers: { Cookie: cookieOf(set) } }), deps, buildRouter());
		expect(next.status).toBe(200);
	});

	it("gives no pass when Turnstile says it isn't a person", async () => {
		const { deps, fake } = createTestDeps();
		fake.check = { result: "failed", detail: "not a person" };
		const res = await (await client(deps, { pass: false })).post("/check", { "cf-turnstile-response": "bad" });
		expect([res.status, res.headers.get("Set-Cookie")]).toEqual([403, null]);
	});

	it("gives an hour's pass when Turnstile can't be reached", async () => {
		const { deps, fake } = createTestDeps();
		fake.check = { result: "unreachable", detail: "HTTP 500" };
		const res = await (await client(deps, { pass: false })).post("/check", { "cf-turnstile-response": "token" });
		expect(res.headers.get("Set-Cookie")).toContain("Max-Age=3600");
	});

	it("limits tries at the check", async () => {
		const { deps, fake } = createTestDeps();
		fake.allowed = false;
		expect((await (await client(deps, { pass: false })).post("/check", {})).status).toBe(429);
	});

	it("limits how fast one address can read pages, and says so", async () => {
		const { deps, fake } = createTestDeps();
		const c = await client(deps);
		fake.pagesAllowed = false;
		expect((await c.get("/browse")).status).toBe(429);
		expect((await c.get("/app.css")).status).toBe(200);
	});

	it("only ever goes back to its own pages", () => {
		for (const bad of ["//evil.com", "/.//evil.com", "/..//evil.com/a", "/x/..//evil.com", "/\\evil.com", "https://evil.com", "evil", "", null, "/check?next=/check"]) expect(safeNext(bad, ORIGIN)).toBe("/");
		expect(safeNext("/title/5?a=b", ORIGIN)).toBe("/title/5?a=b");
	});

	it("refuses a post from another site, and answers on no other hostname", async () => {
		const { deps } = createTestDeps();
		const c = await client(deps);
		expect((await c.send("/services", { method: "POST", body: "on=stan", headers: { Origin: "https://evil.com" } })).status).toBe(403);
		expect((await handleRequest(new Request("https://decisions.workers.dev/"), deps, buildRouter())).status).toBe(404);
	});

	it("sends the security headers on pages, files and refusals", async () => {
		const { deps } = createTestDeps();
		const c = await client(deps);
		for (const path of ["/about", "/app.css", "/nothing"]) {
			const res = await c.get(path);
			expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
			expect(res.headers.get("Content-Security-Policy")).not.toContain("challenges.cloudflare.com");
			expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
		}
		expect((await (await client(deps, { pass: false })).get("/check")).headers.get("Content-Security-Policy")).toContain("https://challenges.cloudflare.com");
	});
});
