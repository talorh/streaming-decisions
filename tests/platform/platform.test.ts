import { describe, expect, it, vi } from "vitest";
import { createFilmApi, FilmQuotaSpent } from "../../src/platform/film-api.ts";
import { createPictures } from "../../src/platform/pictures.ts";
import { createTurnstile } from "../../src/platform/turnstile.ts";
import { jsonIn } from "../../src/platform/workers-ai.ts";

const answering = (body: unknown, o: { status?: number; headers?: Record<string, string> } = {}) => vi.fn(async (..._: Parameters<typeof fetch>) => Response.json(body, o));

describe("the film API", () => {
	it("asks for Australia with the key, and stops before the month's requests run out", async () => {
		const fetch = answering({ shows: { a: { id: "1" } }, changes: [], hasMore: true, nextCursor: "c" }, { headers: { "x-quota-granted": "1000", "x-quota-used": "985" } });
		const films = createFilmApi({ key: "k", fetch });
		expect(await films.changes("new", {})).toEqual({ shows: [{ id: "1" }], changes: [], next: "c" });
		expect(String(fetch.mock.calls[0]?.[0])).toContain("country=au");
		await expect(films.popular("movie")).rejects.toThrow(FilmQuotaSpent);
		expect(fetch).toHaveBeenCalledTimes(1);
	});
	it("says what failed, never the key", async () => {
		const films = createFilmApi({ key: "very-secret", fetch: answering({ message: "Nope" }, { status: 403 }) });
		await expect(films.popular("movie")).rejects.toThrow("Film API popular movie failed (403): Nope");
	});
});

describe("pictures", () => {
	it("come only from the film API's own address", async () => {
		const fetch = vi.fn();
		await expect(createPictures({ bucket: {} as R2Bucket, fetch }).fetchAndKeep("poster/1.jpg", "https://evil.com/a.jpg")).rejects.toThrow("evil.com");
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe("what the film API is told", () => {
	it("is a client's name, which its picture host refuses to answer without", async () => {
		const jpeg = vi.fn(async (..._: Parameters<typeof fetch>) => new Response("jpeg", { headers: { "Content-Type": "image/jpeg" } }));
		await createPictures({ bucket: { put: vi.fn() } as unknown as R2Bucket, fetch: jpeg }).fetchAndKeep("poster/1.jpg", "https://cdn.movieofthenight.com/a.jpg");
		const list = answering({ shows: [], hasMore: false });
		await createFilmApi({ key: "k", fetch: list }).popular("movie");
		for (const call of [jpeg, list]) expect(new Headers(call.mock.calls[0]?.[1]?.headers).get("User-Agent")).toBe("streaming-catalogue/1.0");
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
		expect(() => jsonIn("Sorry, no.")).toThrow("no JSON");
	});
});
