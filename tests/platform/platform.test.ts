import { describe, expect, it, vi } from "vitest";
import { createFilmApi, FilmQuotaSpent } from "../../src/platform/film-api.ts";
import { createTurnstile } from "../../src/platform/turnstile.ts";
import { BACKUP, createAi, jsonIn, MODEL } from "../../src/platform/workers-ai.ts";

const answering = (body: unknown, o: { status?: number; headers?: Record<string, string> } = {}) => vi.fn(async (..._: Parameters<typeof fetch>) => Response.json(body, o));

describe("the film API", () => {
	it("asks for Australia with the key, and stops before the month's requests run out", async () => {
		const fetch = answering({ shows: { a: { id: "1" } }, changes: [], hasMore: true, nextCursor: "c" }, { headers: { "x-quota-granted": "1000", "x-quota-used": "995" } });
		const films = createFilmApi({ key: "k", fetch });
		expect(await films.changes("new", {})).toEqual({ shows: [{ id: "1" }], changes: [], next: "c" });
		expect(String(fetch.mock.calls[0]?.[0])).toContain("country=au");
		expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("User-Agent")).toBe("streaming-catalogue/1.0");
		await expect(films.list({ kind: "movie", by: "popularity_1week" })).rejects.toThrow(FilmQuotaSpent);
		expect(fetch).toHaveBeenCalledTimes(1);
	});
	it("says what failed, never the key", async () => {
		const films = createFilmApi({ key: "very-secret", fetch: answering({ message: "Nope" }, { status: 403 }) });
		await expect(films.list({ kind: "movie", by: "popularity_1week" })).rejects.toThrow("Film API popularity_1week movie failed (403): Nope");
	});
});

describe("Turnstile", () => {
	const verify = (answer: unknown, status = 200) => createTurnstile({ secret: "s", fetch: answering(answer, { status }) }).verify("token", "1.1.1.1", "decisions.talor.org");
	it("takes only a token made for this page on this site", async () => {
		expect((await verify({ success: true, action: "check", hostname: "decisions.talor.org" })).result).toBe("ok");
		expect((await verify({ success: true, action: "signin", hostname: "decisions.talor.org" })).result).toBe("failed");
		expect((await verify({ success: true, action: "check", hostname: "evil.com" })).result).toBe("failed");
		expect((await verify({ success: false, "error-codes": ["timeout-or-duplicate"] })).result).toBe("failed");
		expect((await verify({}, 503)).result).toBe("unreachable");
	});
});

describe("the AI's answer", () => {
	it("is read out of a code fence", () => {
		expect(jsonIn('```json\n{"picks":[]}\n```')).toEqual({ picks: [] });
		expect(jsonIn('{"a":{"b":"}"}} Hope that helps {smile}')).toEqual({ a: { b: "}" } });
		expect(() => jsonIn("Sorry, no.")).toThrow("no JSON");
	});
	it("mends a stray quote after a number, and only there", () => {
		expect(jsonIn('{"titles":[{"name":"Luca 2","year":2021"},{"name":"Space: 1999","year": 1975" }]}')).toEqual({ titles: [{ name: "Luca 2", year: 2021 }, { name: "Space: 1999", year: 1975 }] });
	});
	it("asks the same model again when its thinking ran out of words, before the backup", async () => {
		const asked: string[] = [];
		const run = vi.fn(async (model: string) => { asked.push(model); return asked.length === 1 ? { choices: [{ message: { content: null } }] } : { response: '{"means":null}' }; });
		expect(await createAi({ run } as unknown as Ai).json("system", "question", 100, true)).toEqual({ means: null });
		expect(asked).toEqual([MODEL, MODEL]);
	});
	it("comes from the backup model when the first can't answer", async () => {
		const asked: string[] = [];
		const run = vi.fn(async (model: string) => { asked.push(model); if (asked.length === 1) throw new Error("model retired"); return { response: '{"picks":[]}' }; });
		expect(await createAi({ run } as unknown as Ai).json("system", "question", 100)).toEqual({ picks: [] });
		expect(asked).toEqual([MODEL, BACKUP]);
	});
});
