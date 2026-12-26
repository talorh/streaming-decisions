// Suggestions for a description. The question's meaning finds titles in the search index and the AI's filters find popular
// ones; the AI picks from those, with the skills for this kind of question (skills.ts). Each part can fail on its own and there's still an answer from what's left.
import type { AppDeps } from "../../app/deps.ts";
import { tooMany } from "../../app/errors.ts";
import { clip } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import type { Filters, Picked } from "./ask-prompts.ts";
import { candidates } from "./candidates.ts";
import { pickTitles } from "./pick-titles.ts";
import { orElse } from "./or-else.ts";
import { readQuestion } from "./read-question.ts";
import { searchesFor } from "./searches.ts";
import { SKILLS, skillsFor } from "./skills.ts";
import { clearOldUse, countUse, SITE } from "./usage-repository.ts";

export interface Pick { title: Card; why: string }
/** `missing`: the title both readings say is meant, when it isn't on the services that are on. */
export interface Suggestions { picks: Pick[]; byAi: boolean; missing: string | null }

/** A day's suggestions: one visitor's, and the whole site's (what the AI can cost has a ceiling whoever is asking). */
export const A_VISITOR_A_DAY = 60, SITE_A_DAY = 300;
const MOST_PICKS = 5, FALLBACK_PICKS = 6, MOST_SEQUELS = 2;
const OPEN: Filters = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, person: null, means: null, similar: [], like: null, skills: [], meaning: "" };

/** Children are mentioned: their list doesn't depend on the AI having read the question. */
const CHILDREN = /\b(kids?|child(ren)?|toddlers?|pre-?schoolers?|little ones?|years? olds?|years?-olds?)\b/i;

async function countToday(deps: AppDeps, passId: string): Promise<void> {
	const [mine = 0, site = 0] = await countUse(deps.db, [passId, SITE], deps.now());
	if (site === 1) await clearOldUse(deps.db, deps.now());
	if (mine > A_VISITOR_A_DAY || site > SITE_A_DAY) throw tooMany("That's all the suggestions for today. Browse and search still work.");
}

export async function suggest(deps: AppDeps, question: string, services: string[], passId: string): Promise<Suggestions> {
	await countToday(deps, passId);
	const read = await orElse("read", readQuestion(deps, question), { filters: OPEN, sure: false });
	const filters = { ...read.filters, kids: read.filters.kids || CHILDREN.test(question) };
	const skills = skillsFor(filters);
	const search = searchesFor(deps, filters, services);
	const { titles: start, meant, series } = await candidates(search, question, filters, skills, orElse);
	const missing = read.sure && !meant ? (filters.means?.name ?? null) : null;
	const asked = [`What they said: ${question}`, `Children watching: ${filters.kids ? "yes" : "not mentioned"}`,
		...skills.map((id) => `Advice for this kind of question: ${SKILLS[id].how}`),
		meant ? `They may mean number 1, ${meant.name}. If its story fits what they said, put it first. If another on the list fits every detail better, put that first.` : ""].filter(Boolean).join("\n");
	const said = await orElse("pick", pickTitles(deps, search, asked, start, orElse), null);
	const picks = said ? withMeant(chosen(said.picks, said.titles), read.sure ? meant : null, series) : [];
	if (picks.length || said) return { picks, byAi: true, missing };
	return { picks: start.slice(0, FALLBACK_PICKS).map((title) => ({ title, why: clip(title.overview, 130) })), byAi: false, missing };
}

/** A title both readings named is always among the picks (first, when the AI passed over it), with its sequels after it. */
function withMeant(picks: Pick[], meant: Card | null, series: Card[]): Pick[] {
	if (!meant) return picks;
	const had = (t: Card) => picks.find((p) => p.title.id === t.id);
	const first = had(meant) ?? { title: meant, why: "This sounds like the one you mean." };
	const sequels = series.slice(0, MOST_SEQUELS).map((t) => had(t) ?? { title: t, why: clip(t.overview, 130) });
	const front = [first, ...sequels];
	return [...front, ...picks.filter((p) => !front.some((f) => f.title.id === p.title.id))].slice(0, MOST_PICKS);
}

/** Only numbers on the list count, each once. */
function chosen(said: Picked[], titles: Card[]): Pick[] {
	const picks = new Map<string, Pick>();
	for (const { n, why } of said) {
		const title = titles[n - 1];
		if (title && !picks.has(title.id) && picks.size < MOST_PICKS) picks.set(title.id, { title, why: clip(why, 220) });
	}
	return [...picks.values()];
}
