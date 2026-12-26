// Suggestions for a description. The question's meaning finds titles in the search index and the AI's filters find popular
// ones; the AI picks from those. Each part can fail on its own and there's still an answer from what's left.
import type { AppDeps } from "../../app/deps.ts";
import { tooMany } from "../../app/errors.ts";
import { clip, searchable } from "../../shared/words.ts";
import { personNamed, titlesWith } from "../catalogue/search-repository.ts";
import { type Card, listCards, type Wanted } from "../catalogue/catalogue-repository.ts";
import { type Filters, filtersSchema, PICK, picksSchema, READ, shortlist } from "./ask-prompts.ts";
import { clearOldUse, countUse, SITE } from "./usage-repository.ts";

export interface Pick { title: Card; why: string }
export interface Suggestions { picks: Pick[]; byAi: boolean }

/** A day's suggestions: one visitor's, and the whole site's (what the AI can cost has a ceiling whoever is asking). */
export const A_VISITOR_A_DAY = 60, SITE_A_DAY = 600;
const BY_MEANING = 18, BY_FILTER = 10, MOST_PICKS = 5, FALLBACK_PICKS = 6;
const OPEN: Filters = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, person: null, meaning: "" };

/** Children are mentioned: their list doesn't depend on the AI having read the question. */
const CHILDREN = /\b(kids?|child(ren)?|toddlers?|pre-?schoolers?|little ones?|years? olds?|years?-olds?)\b/i;

/** Non-fatal by design: the answer uses what the other parts found. Logged, never with the question. */
async function orElse<T>(part: string, work: Promise<T>, otherwise: T): Promise<T> {
	try {
		return await work;
	} catch (err) {
		console.error(JSON.stringify({ event: "suggest_part_failed", part, error: String(err) }));
		return otherwise;
	}
}

async function countToday(deps: AppDeps, passId: string): Promise<void> {
	const [mine = 0, site = 0] = await countUse(deps.db, [passId, SITE], deps.now());
	if (site === 1) await clearOldUse(deps.db, deps.now());
	if (mine > A_VISITOR_A_DAY || site > SITE_A_DAY) throw tooMany("That's all the suggestions for today. Browse and search still work.");
}

export async function suggest(deps: AppDeps, question: string, services: string[], passId: string): Promise<Suggestions> {
	await countToday(deps, passId);
	const read = await orElse("read", deps.ai.json(READ, question, 300).then((said) => filtersSchema.parse(said)), OPEN);
	const filters = { ...read, kids: read.kids || CHILDREN.test(question) };
	const titles = await candidates(deps, question, filters, services);
	if (!titles.length) return { picks: [], byAi: false };
	const said = await orElse("pick", deps.ai.json(PICK, `What they said: ${question}\nChildren watching: ${filters.kids ? "yes" : "not mentioned"}${filters.person ? `\nThey asked for ${filters.person}. The list doesn't say who is in each title, so don't leave one out for that.` : ""}\n\nThe list:\n${shortlist(titles)}`, 700).then((x) => picksSchema.parse(x).picks), null);
	const picks = said ? chosen(said, titles) : [];
	if (picks.length || said) return { picks, byAi: true };
	return { picks: titles.slice(0, FALLBACK_PICKS).map((title) => ({ title, why: clip(title.overview, 130) })), byAi: false };
}

/** Only numbers on the list count, each once. */
function chosen(said: Array<{ n: number; why: string }>, titles: Card[]): Pick[] {
	const picks = new Map<string, Pick>();
	for (const { n, why } of said) {
		const title = titles[n - 1];
		if (title && !picks.has(title.id) && picks.size < MOST_PICKS) picks.set(title.id, { title, why: clip(why, 220) });
	}
	return [...picks.values()];
}

async function candidates(deps: AppDeps, question: string, f: Filters, services: string[]): Promise<Card[]> {
	const strict: Wanted = {
		services, now: deps.now(), limit: BY_FILTER, kind: f.kind ?? undefined, maxMinutes: f.max_minutes ?? undefined, minYear: f.min_year ?? undefined, maxYear: f.max_year ?? undefined,
		without: f.kids ? [...new Set([...f.avoid, "horror", "war", "crime"])] : f.avoid,
	};
	// Children are only ever offered what's listed as family or animation.
	const forKids = f.kids ? ["family", "animation"] : undefined;
	const byMeaning = async () => {
		const [values = []] = await deps.ai.embed([f.meaning ? `${question}. ${f.meaning}` : question]);
		const ids = await deps.index.closest(values, f.kind ?? undefined);
		const place = new Map(ids.map((id, i) => [id, i]));
		const found = await listCards(deps.db, { ...strict, ids, genres: forKids, limit: 100 });
		return found.sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)).slice(0, BY_MEANING);
	};
	const byFilter = async () => {
		const found = await listCards(deps.db, { ...strict, genres: f.genres.length ? f.genres : forKids, minRating: 60, limit: f.kids ? 60 : BY_FILTER });
		return (f.kids ? found.filter((t) => t.genres.some((g) => forKids?.includes(g))) : found).slice(0, BY_FILTER);
	};
	const theirs = f.person ? await withPerson(deps, f.person, strict, forKids) : [];
	if (theirs.length) return theirs;
	const [near, popular] = await Promise.all([orElse("meaning", byMeaning(), []), byFilter()]);
	return [...new Map([...near, ...popular].map((t) => [t.id, t])).values()];
}

/** What someone named in the question is in, of what fits it. None when they aren't known: the rest of the question still counts. */
async function withPerson(deps: AppDeps, name: string, strict: Wanted, forKids: string[] | undefined): Promise<Card[]> {
	const q = searchable(name), person = q ? await personNamed(deps.db, q) : null;
	if (person?.search !== q) return [];
	const ids = (await titlesWith(deps.db, q, strict.services, strict.now, 100)).map((t) => t.id);
	return listCards(deps.db, { ...strict, ids, genres: forKids, limit: BY_MEANING });
}
