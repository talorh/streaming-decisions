// Suggestions for a description. The question's meaning finds titles in the search index and the AI's filters find popular
// ones; the AI picks from those, with the skills for this kind of question (skills.ts). Each part can fail on its own and there's still an answer from what's left.
import type { AppDeps } from "../../app/deps.ts";
import { tooMany } from "../../app/errors.ts";
import { clip, noDashes, searchable } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { seriesNames } from "../catalogue/search-repository.ts";
import type { Filters } from "./ask-prompts.ts";
import { candidates } from "./candidates.ts";
import { childrenWatching } from "./children.ts";
import { type Group, otherIdeas } from "./idea-groups.ts";
import { arrange, nameIdeas } from "./more-ideas.ts";
import { type Picked, pickTitles } from "./pick-titles.ts";
import { orElse } from "./or-else.ts";
import { readQuestion } from "./read-question.ts";
import { searchesFor } from "./searches.ts";
import { elsewhere, SEQUEL_FIT, switchedOff, withSeries } from "./series-together.ts";
import { SKILLS, skillsFor } from "./skills.ts";
import { clearOldUse, countUse, SITE } from "./usage-repository.ts";

/** `fit`: how much of what they said is true of it, from 0 to 100. */
export interface Pick { title: Card; why: string; fit: number | null }
/** A title that isn't on the services that are on. `card`: where it is, when that's one that's switched off. */
export interface Missing { name: string; card: Card | null }
/** `missing`: the title both readings say is meant, when it isn't on the services that are on. `off`: others in the best match's series, on services that are switched off. */
export interface Suggestions { picks: Pick[]; more: Group[]; byAi: boolean; missing: Missing | null; off: Card[] }

/** A day's suggestions: one visitor's, one home's whoever has the pass, and the whole site's (what the AI can cost has a ceiling whoever is asking). */
export const A_VISITOR_A_DAY = 60, A_HOME_A_DAY = 150, SITE_A_DAY = 300;
const MOST_PICKS = 5, FALLBACK_PICKS = 6, MOST_SEQUELS = 2, MEANT_FIT = 90, WORST_FIT = 50, GOOD_FIT = 60;
const OPEN: Filters = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, person: null, means: null, similar: [], like: null, skills: [], meaning: "" };

async function countToday(deps: AppDeps, passId: string, home: string): Promise<void> {
	// One after the other: a visitor past their own limit doesn't use up the site's.
	const tooManyOf = async (who: string, most: number) => (await countUse(deps.db, who, deps.now())) > most;
	const past = (await tooManyOf(passId, A_VISITOR_A_DAY)) || (home !== passId && (await tooManyOf(home, A_HOME_A_DAY)));
	const site = past ? null : await countUse(deps.db, SITE, deps.now());
	if (site === 1) await clearOldUse(deps.db, deps.now());
	if (site === null || site > SITE_A_DAY) throw tooMany("That's all the suggestions for today. Browse and search still work.");
}

export async function suggest(deps: AppDeps, question: string, services: string[], passId: string, home = passId): Promise<Suggestions> {
	const began = deps.now().getTime();
	await countToday(deps, passId, home);
	// Named while the question is being read, so a plain wish waits no longer for them.
	const early = orElse("naming", nameIdeas(deps, question), []);
	const read = await orElse("read", readQuestion(deps, question), { filters: OPEN, sure: false });
	// When both readings know the title, any children are the ones in its story, unless the AI says they're watching.
	const filters = { ...read.filters, kids: read.filters.kids || (!read.sure && childrenWatching(question)) };
	const skills = skillsFor(filters);
	const search = searchesFor(deps, filters, services);
	// Around a title, what to name depends on which one it is.
	const known = (filters.means || filters.like ? orElse("naming", nameIdeas(deps, question, filters), []) : early).then((names) => orElse("named", search.all(names), []));
	const { titles: start, meant, series, liked } = await candidates(search, question, filters, skills, filters.means ? Promise.resolve([]) : known, orElse);
	const missing = read.sure && !meant && !filters.kids && filters.means ? { name: filters.means.name, card: await orElse("missing", elsewhere(deps, filters, services), null) } : null;
	const asked = [`What they said: ${question}`, `Children watching: ${filters.kids ? "yes" : "not mentioned"}`,
		...skills.map((id) => `Advice for this kind of question: ${SKILLS[id].how}`),
		meant ? `They may mean number 1, ${meant.name}. If its story fits what they said, it scores highest. If another on the list fits every detail better, score that higher.` : ""].filter(Boolean).join("\n");
	const said = await orElse("pick", pickTitles(deps, search, asked, start, began, orElse), null);
	if (said) {
		const matches = chosen(said.picks);
		// One reading is enough when the picks agree with it.
		const agreed = read.sure || matches.some((p) => p.title.id === meant?.id && (p.fit ?? 0) >= MEANT_FIT);
		const own = withMeant(matches, agreed ? meant : null, series);
		const leave = new Set([...said.picks.filter((p) => p.fit < WORST_FIT).map((p) => p.title.id), ...(liked ? [liked.id] : [])]);
		const picks = await orElse("series", withSeries(search, own, leave, MOST_PICKS), own), seen = [...picks.map((p) => p.title), ...(liked ? [liked] : [])], named = await known;
		const [off, ideas] = await Promise.all([orElse("switched off", switchedOff(deps, filters, services, picks, leave), []), orElse("ideas", arrange(deps, question, filters, seen, named, said.titles), { rows: [], star: null })]);
		const more = await otherIdeas(deps, search, ideas, { picks, about: meant ?? liked, known: named, liked, services, home });
		// "Harry Potter" isn't missing when his films are the matches.
		const found = missing && !missing.card && picks.some((p) => seriesNames(p.title.name).slice(1).includes(searchable(missing.name)));
		return { picks, more, byAi: true, missing: found ? null : missing, off };
	}
	return { picks: start.slice(0, FALLBACK_PICKS).map((title) => ({ title, why: clip(title.overview, 130), fit: null })), more: [], byAi: false, missing, off: [] };
}

/** A title both readings named is always the first pick, then its sequels and anything the AI says fits better. */
function withMeant(picks: Pick[], meant: Card | null, series: Card[]): Pick[] {
	if (!meant) return picks;
	const had = (t: Card) => picks.find((p) => p.title.id === t.id);
	const said = had(meant) ?? { title: meant, why: "This sounds like the one you mean.", fit: MEANT_FIT };
	const first = { ...said, fit: Math.max(said.fit ?? 0, MEANT_FIT) };
	// The ones it picked, then the oldest of the rest.
	const picked = series.filter(had), rest = series.filter((t) => !had(t)).slice(0, Math.max(0, MOST_SEQUELS - picked.length));
	const sequels = [...picked, ...rest].slice(0, MOST_PICKS - 1).map((t) => had(t) ?? { title: t, why: clip(t.overview, 130), fit: SEQUEL_FIT });
	// When it's the title in the joke, anything that fits less well isn't a match, only something like it.
	const others = picks.filter((p) => p.title.id !== meant.id && (p.fit ?? 0) > (had(meant)?.fit ?? 0) && !sequels.some((s) => s.title.id === p.title.id)).slice(0, MOST_PICKS - 1 - sequels.length);
	return [first, ...[...sequels, ...others].sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0))];
}

/** The best match first, each once, and only ones that match at least half of what was said. */
function chosen(said: Picked[]): Pick[] {
	const picks = new Map<string, Pick>();
	// Half a match is only worth showing when there's nothing better.
	const least = said.some((p) => p.fit >= GOOD_FIT) ? GOOD_FIT : WORST_FIT;
	for (const { title, why, fit } of [...said].sort((a, b) => b.fit - a.fit)) {
		if (fit >= least && !picks.has(title.id) && picks.size < MOST_PICKS) picks.set(title.id, { title, why: clip(noDashes(why), 220), fit });
	}
	return [...picks.values()];
}
