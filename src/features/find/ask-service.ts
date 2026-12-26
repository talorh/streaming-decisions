// Suggestions for a description. The question's meaning finds titles in the search index and the AI's filters find popular
// ones; the AI picks from those. Each part can fail on its own and there's still an answer from what's left.
import type { AppDeps } from "../../app/deps.ts";
import { tooMany } from "../../app/errors.ts";
import { clip } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { type Filters, filtersSchema, PICK, picksSchema, READ, shortlist } from "./ask-prompts.ts";
import { candidates } from "./candidates.ts";
import { clearOldUse, countUse, SITE } from "./usage-repository.ts";

export interface Pick { title: Card; why: string }
export interface Suggestions { picks: Pick[]; byAi: boolean }

/** A day's suggestions: one visitor's, and the whole site's (what the AI can cost has a ceiling whoever is asking). */
export const A_VISITOR_A_DAY = 60, SITE_A_DAY = 600;
const MOST_PICKS = 5, FALLBACK_PICKS = 6;
const OPEN: Filters = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, person: null, means: null, similar: [], meaning: "" };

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
	const read = await orElse("read", deps.ai.json(READ, question, 500).then((said) => filtersSchema.parse(said)), OPEN);
	const filters = { ...read, kids: read.kids || CHILDREN.test(question) };
	const { titles, meant } = await candidates(deps, question, filters, services, orElse);
	if (!titles.length) return { picks: [], byAi: false };
	const said = await orElse("pick", deps.ai.json(PICK, `What they said: ${question}\nChildren watching: ${filters.kids ? "yes" : "not mentioned"}${filters.person ? `\nThey asked for ${filters.person}. The list doesn't say who is in each title, so don't leave one out for that.` : ""}${meant ? `\nThey seem to mean number 1, ${meant.name}: put it first, then ones like it.` : ""}\n\nThe list:\n${shortlist(titles)}`, 700).then((x) => picksSchema.parse(x).picks), null);
	const picks = said ? withMeant(chosen(said, titles), meant) : [];
	if (picks.length || said) return { picks, byAi: true };
	return { picks: titles.slice(0, FALLBACK_PICKS).map((title) => ({ title, why: clip(title.overview, 130) })), byAi: false };
}

/** What they were hinting at always comes first, even if the AI passed over it. */
function withMeant(picks: Pick[], meant: Card | null): Pick[] {
	if (!meant) return picks;
	const first = picks.find((p) => p.title.id === meant.id) ?? { title: meant, why: "This sounds like the one you mean." };
	return [first, ...picks.filter((p) => p !== first)].slice(0, MOST_PICKS);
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
