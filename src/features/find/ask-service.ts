// Suggestions for a description. The question's meaning finds titles in the search index and the AI's filters find popular
// ones; the AI picks from those. Each part can fail on its own and there's still an answer from what's left.
import type { AppDeps } from "../../app/deps.ts";
import { tooMany } from "../../app/errors.ts";
import { clip } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { type Filters, PICK, picksSchema, shortlist } from "./ask-prompts.ts";
import { candidates } from "./candidates.ts";
import { readQuestion } from "./read-question.ts";
import { clearOldUse, countUse, SITE } from "./usage-repository.ts";

export interface Pick { title: Card; why: string }
/** `missing`: the title both readings say is meant, when it isn't on the services that are on. */
export interface Suggestions { picks: Pick[]; byAi: boolean; missing: string | null }

/** A day's suggestions: one visitor's, and the whole site's (what the AI can cost has a ceiling whoever is asking). */
export const A_VISITOR_A_DAY = 60, SITE_A_DAY = 300;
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
	const read = await orElse("read", readQuestion(deps, question), { filters: OPEN, sure: false });
	const filters = { ...read.filters, kids: read.filters.kids || CHILDREN.test(question) };
	const { titles, meant } = await candidates(deps, question, filters, services, orElse);
	const missing = read.sure && !meant ? (filters.means?.name ?? null) : null;
	if (!titles.length) return { picks: [], byAi: false, missing };
	const said = await orElse("pick", deps.ai.json(PICK, `What they said: ${question}\nChildren watching: ${filters.kids ? "yes" : "not mentioned"}${filters.person ? `\nThey asked for ${filters.person}. The list doesn't say who is in each title, so don't leave one out for that.` : ""}${meant ? `\nThey may mean number 1, ${meant.name}. If its story fits what they said, put it first, then ones like it. If another on the list fits every detail better, put that first.` : ""}\n\nThe list:\n${shortlist(titles)}`, 700).then((x) => picksSchema.parse(x).picks), null);
	const picks = said ? withMeant(chosen(said, titles), read.sure ? meant : null) : [];
	if (picks.length || said) return { picks, byAi: true, missing };
	return { picks: titles.slice(0, FALLBACK_PICKS).map((title) => ({ title, why: clip(title.overview, 130) })), byAi: false, missing };
}

/** A title both readings named is always among the picks: first when the AI passed over it, otherwise where the AI put it. */
function withMeant(picks: Pick[], meant: Card | null): Pick[] {
	if (!meant || picks.some((p) => p.title.id === meant.id)) return picks;
	return [{ title: meant, why: "This sounds like the one you mean." }, ...picks].slice(0, MOST_PICKS);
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
