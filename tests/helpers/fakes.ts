import type { AppConfig } from "../../src/app/config.ts";
import type { AppDeps } from "../../src/app/deps.ts";
import type { FilmPage, ListQuery } from "../../src/platform/film-api.ts";
import type { IndexedTitle } from "../../src/platform/title-index.ts";
import type { TurnstileCheck } from "../../src/platform/turnstile.ts";
import { createTestDb } from "./d1-sqlite.ts";

export const NOW = new Date("2026-12-26T00:00:00.000Z");
export const TEST_CONFIG: AppConfig = { turnstileSiteKey: "site-key", turnstileSecret: "secret", passSecret: "pass-secret", filmKey: "film-key", siteHost: "decisions.talor.org", staging: false };

/** The AI searching before it picks. */
export class Rounds { left: unknown[]; constructor(left: unknown[]) { this.left = left; } }

export class FakeAi {
	/** The reading of the question, the picks (or `new Rounds([...])`, one for each time it's asked to pick), and the second reading when it differs. A function is called for its answer, once the list is there. Nothing, or an Error, is thrown. */
	answers: unknown[] = [];
	asked: Array<{ system: string; question: string }> = [];
	embedDown = false;
	/** For More like this: what it names, then each choice it makes. */
	named: string | null = null;
	likes: unknown[] = [];
	likeAsked: string[] = [];
	/** What the last check on those rows was shown, and takes out. */
	checkAsked = "";
	drop: number[] = [];
	/** For Find's other ideas: what it names, the rows it arranges (a function is given the list's numbers by name), and what it was told. */
	suited: string[] = [];
	ideas: ((n: (...names: string[]) => number[]) => unknown) | null = null;
	ideasAsked = "";
	/** Which titles are fine for children, by number. */
	judged: { fine: number[] } | null = null;
	/** What the picks were made from: the question and its numbered list. */
	get list() { return this.asked.findLast((a) => a.system.includes('"picks"'))?.question ?? ""; }
	async json(system: string, question: string) {
		if (system.startsWith("You arrange")) {
			this.ideasAsked = question;
			if (!this.ideas) throw new Error("Workers AI gave no answer");
			return this.ideas((...names) => names.map((name) => Number(question.match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1] ?? 999)));
		}
		const like = system.includes('"closest"') ? this.likes.shift() : undefined;
		if (system.includes('"closest"')) { this.likeAsked.push(question); if (!like) throw new Error("Workers AI gave no answer"); return typeof like === "function" ? (like as () => unknown)() : like; }
		if (system.includes('"drop"')) { this.checkAsked = question; return { drop: this.drop }; }
		if (system.includes('"fine"')) { if (!this.judged) throw new Error("Workers AI gave no answer"); return this.judged; }
		this.asked.push({ system, question });
		const [read, picks, second = read] = this.answers;
		const reading = !system.includes('"picks"');
		const next = !reading ? (picks instanceof Rounds ? picks.left.shift() : picks) : this.asked.filter((a) => a.system === system).length === 1 ? read : second;
		if (next === undefined || next instanceof Error) throw next ?? new Error("Workers AI gave no answer");
		return typeof next === "function" ? (next as () => unknown)() : next;
	}
	async lines<T>(system: string, question: string, _words: number, read: (text: string) => T): Promise<T> {
		if (system.includes("A family has said")) return read(this.suited.map((name) => `${name} | 2010`).join("\n"));
		this.likeAsked.push(question);
		if (!this.named) throw new Error("Workers AI gave no answer");
		return read(this.named);
	}
	async embed(texts: string[]) {
		if (this.embedDown) throw new Error("Workers AI embed didn't answer");
		return texts.map(() => [1, 2, 3]);
	}
}
export class FakeIndex {
	near: string[] = [];
	saved: IndexedTitle[] = [];
	removed: string[] = [];
	/** Vectorize takes 100 ids to remove and 1,000 titles to save at a time. */
	async remove(ids: string[]) { if (this.down || ids.length > 100) throw new Error("VECTOR_DELETE_ERROR (code = 40007): too many ids in payload"); this.removed.push(...ids); }
	saves = 0;
	async save(titles: IndexedTitle[]) { if (titles.length > 1000) throw new Error("VECTOR_UPSERT_ERROR: too many vectors"); this.saves++; this.saved.push(...titles); }
	async closest() { return this.near; }
	async like() { if (this.down) throw new Error("Vectorize didn't answer"); return this.near; }
	down = false;
}
const NONE: FilmPage = { shows: [], changes: [], next: null };
export class FakeFilms {
	pages: Record<string, FilmPage[]> = {};
	calls: string[] = [];
	down = new Set<string>();
	private next(id: string) {
		this.calls.push(id);
		if (this.down.has(id)) throw new Error(`Film API ${id} didn't answer`);
		return this.pages[id]?.shift() ?? NONE;
	}
	asked: Array<{ kind: string; from: string | undefined; cursor: string | null }> = [];
	async changes(kind: string, o: { from?: Date; cursor?: string | null }) {
		this.asked.push({ kind, from: o.from?.toISOString(), cursor: o.cursor ?? null });
		return this.next(kind);
	}
	remaining: number | null = null;
	async list(q: ListQuery, cursor: string | null = null) { return this.next(q.by === "popularity_1week" ? q.kind : `${q.by} ${q.kind} ${cursor ?? "start"}`); }
	left() { return this.remaining; }
}

export function createTestDeps(o: { config?: Partial<AppConfig> } = {}) {
	const ai = new FakeAi(), index = new FakeIndex(), films = new FakeFilms();
	const fake = { check: { result: "ok", detail: "" } as TurnstileCheck, allowed: true, pagesAllowed: true, now: NOW };
	const limit = { allows: async () => fake.allowed };
	const deps: AppDeps = {
		db: createTestDb(), config: { ...TEST_CONFIG, ...o.config }, ai, index, films, askLimit: limit, checkLimit: limit, pageLimit: { allows: async () => fake.pagesAllowed },
		turnstile: { verify: async () => fake.check },
		assets: { fetch: async () => new Response("asset") },
		now: () => fake.now,
	};
	return { deps, ai, index, films, fake };
}
