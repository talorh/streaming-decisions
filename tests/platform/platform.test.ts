import { describe, expect, it, vi } from "vitest";
import { createFilmApi, FilmQuotaSpent } from "../../src/platform/film-api.ts";
import { createTurnstile } from "../../src/platform/turnstile.ts";
import { namedIn } from "../../src/features/title/named-lines.ts";
import { BACKUP, createAi, type How, jsonIn, MODEL, SECOND } from "../../src/platform/workers-ai.ts";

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
	const models = async (answers: unknown[], how?: How) => {
		const asked: string[] = [];
		const run = vi.fn(async (model: string) => { asked.push(model); const a = answers[asked.length - 1]; if (a instanceof Error) throw a; return a; });
		return { said: await createAi({ run } as unknown as Ai).json("system", "question", 100, how), asked };
	};
	const good = { response: '{"picks":[]}' }, limited = new Error("3021: rate limiting: inference request per min rate reached");
	it("comes from the other model when one is past its limit or thinks in circles, then the backup", async () => {
		expect(await models([limited, good])).toEqual({ said: { picks: [] }, asked: [MODEL, SECOND] });
		expect(await models([{ choices: [{ message: { content: null } }] }, good], { think: true, second: true })).toEqual({ said: { picks: [] }, asked: [SECOND, MODEL] });
		expect((await models([limited, { response: "Sorry, no." }, good])).asked).toEqual([MODEL, SECOND, BACKUP]);
	});
	it("takes names a line at a time, whatever's around them", () => {
		expect(namedIn("Here you go:\n1. Jaws | 1975\n- **Up** | 2009\n12 Angry Men | 1957\nBluey |")).toEqual([{ name: "Jaws", year: 1975 }, { name: "Up", year: 2009 }, { name: "12 Angry Men", year: 1957 }, { name: "Bluey", year: null }]);
		expect(() => namedIn("I can't help with that.")).toThrow("named no titles");
	});
});
