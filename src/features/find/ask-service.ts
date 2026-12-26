// Suggestions for a description. The question's meaning finds titles in the search index and the AI's filters find popular
// ones; the AI picks from those, with the skills for this kind of question (skills.ts). Each part can fail on its own and there's still an answer from what's left.
import type { AppDeps } from "../../app/deps.ts";
import { tooMany } from "../../app/errors.ts";
import { clip, noDashes } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import type { Filters, Picked, PickedGroup } from "./ask-prompts.ts";
import { candidates } from "./candidates.ts";
import { childrenWatching } from "./children.ts";
import { type Idea, moreIdeas, withStar } from "./more-ideas.ts";
import { pickTitles } from "./pick-titles.ts";
import { orElse } from "./or-else.ts";
import { readQuestion } from "./read-question.ts";
import { searchesFor } from "./searches.ts";
import { SEQUEL_FIT, switchedOff, withSeries } from "./series-together.ts";
import { SKILLS, skillsFor } from "./skills.ts";
import { clearOldUse, countUse, SITE } from "./usage-repository.ts";

/** `fit`: how much of what they said is true of it, from 0 to 100. */
export interface Pick { title: Card; why: string; fit: number | null }
/** Others they might like, and what connects them to the question. */
export interface Group { heading: string; titles: Card[] }
/** `missing`: the title both readings say is meant, when it isn't on the services that are on. `off`: others in the best match's series, on services that are switched off. */
export interface Suggestions { picks: Pick[]; more: Group[]; byAi: boolean; missing: string | null; off: Card[] }

/** A day's suggestions: one visitor's, and the whole site's (what the AI can cost has a ceiling whoever is asking). */
export const A_VISITOR_A_DAY = 60, SITE_A_DAY = 300;
const MOST_PICKS = 5, FALLBACK_PICKS = 6, MOST_SEQUELS = 2, MEANT_FIT = 90, WORST_FIT = 50, MOST_GROUPS = 3, IN_A_GROUP = 8, FEWEST_IDEAS = 3, FEWEST_PICKED = 2;
const OPEN: Filters = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, person: null, means: null, similar: [], like: null, skills: [], meaning: "" };

async function countToday(deps: AppDeps, passId: string): Promise<void> {
	// One after the other: a visitor past their own limit doesn't use up the site's.
	const mine = await countUse(deps.db, passId, deps.now());
	const site = mine > A_VISITOR_A_DAY ? null : await countUse(deps.db, SITE, deps.now());
	if (site === 1) await clearOldUse(deps.db, deps.now());
	if (site === null || site > SITE_A_DAY) throw tooMany("That's all the suggestions for today. Browse and search still work.");
}

export async function suggest(deps: AppDeps, question: string, services: string[], passId: string): Promise<Suggestions> {
	const began = deps.now().getTime();
	await countToday(deps, passId);
	const read = await orElse("read", readQuestion(deps, question), { filters: OPEN, sure: false });
	// When both readings know the title, any children are the ones in its story, unless the AI says they're watching.
	const filters = { ...read.filters, kids: read.filters.kids || (!read.sure && childrenWatching(question)) };
	const skills = skillsFor(filters);
	const search = searchesFor(deps, filters, services);
	const { titles: start, meant, series, liked } = await candidates(search, question, filters, skills, orElse);
	const missing = read.sure && !meant && !filters.kids ? (filters.means?.name ?? null) : null;
	const asked = [`What they said: ${question}`, `Children watching: ${filters.kids ? "yes" : "not mentioned"}`,
		...skills.map((id) => `Advice for this kind of question: ${SKILLS[id].how}`),
		meant ? `They may mean number 1, ${meant.name}. If its story fits what they said, it scores highest. If another on the list fits every detail better, score that higher.` : ""].filter(Boolean).join("\n");
	const [said, ideas] = await Promise.all([orElse("pick", pickTitles(deps, search, asked, start, began, orElse), null), orElse("ideas", moreIdeas(deps, search, question, filters), [])]);
	if (said) {
		const own = withMeant(chosen(said.picks, said.titles), read.sure ? meant : null, series);
		const leave = new Set([...said.picks.filter((p) => p.fit < WORST_FIT).flatMap((p) => said.titles[p.n - 1]?.id ?? []), ...(liked ? [liked.id] : [])]);
		const picks = await orElse("series", withSeries(search, own, leave, MOST_PICKS), own);
		const off = await orElse("switched off", switchedOff(deps, filters, services, picks, leave), []);
		const all = await orElse("star", withStar(search, ideas, picks), ideas);
		return { picks, more: grouped(all, said, [...picks.map((p) => p.title.id), ...(liked ? [liked.id] : [])]), byAi: true, missing, off };
	}
	return { picks: start.slice(0, FALLBACK_PICKS).map((title) => ({ title, why: clip(title.overview, 130), fit: null })), more: [], byAi: false, missing, off: [] };
}

/** A title both readings named is always the first pick, and its sequels are always among the rest. */
function withMeant(picks: Pick[], meant: Card | null, series: Card[]): Pick[] {
	if (!meant) return picks;
	const had = (t: Card) => picks.find((p) => p.title.id === t.id);
	const said = had(meant) ?? { title: meant, why: "This sounds like the one you mean.", fit: MEANT_FIT };
	const first = { ...said, fit: Math.max(said.fit ?? 0, MEANT_FIT) };
	const sequels = series.slice(0, MOST_SEQUELS).map((t) => had(t) ?? { title: t, why: clip(t.overview, 130), fit: SEQUEL_FIT });
	const others = picks.filter((p) => p.title.id !== meant.id && !sequels.some((s) => s.title.id === p.title.id)).slice(0, MOST_PICKS - 1 - sequels.length);
	return [first, ...[...sequels, ...others].sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0))];
}

/** The best match first. Only numbers on the list count, each once, and only ones that match at least half of what was said. */
function chosen(said: Picked[], titles: Card[]): Pick[] {
	const picks = new Map<string, Pick>();
	for (const { n, why, fit } of [...said].sort((a, b) => b.fit - a.fit)) {
		const title = titles[n - 1];
		if (title && fit >= WORST_FIT && !picks.has(title.id) && picks.size < MOST_PICKS) picks.set(title.id, { title, why: clip(noDashes(why), 220), fit });
	}
	return [...picks.values()];
}

/** The AI's ideas, then the groups made with the picks if there's room, without anything already shown above them. */
function grouped(ideas: Idea[], said: { more: PickedGroup[]; titles: Card[] }, above: string[]): Group[] {
	const shown = new Set(above), groups: Group[] = [];
	const add = (from: Idea[], fewest: number, enough: number) => {
		for (const g of from) {
			const fresh = g.titles.filter((t, i, all) => !shown.has(t.id) && all.findIndex((x) => x.id === t.id) === i).slice(0, IN_A_GROUP);
			if (fresh.length < fewest || groups.length >= enough) continue;
			for (const t of fresh) shown.add(t.id);
			groups.push({ heading: clip(noDashes(g.heading), 60), titles: fresh });
		}
	};
	add(ideas, FEWEST_IDEAS, MOST_GROUPS);
	// Their titles are often obscure, so they only fill in when there's next to nothing else.
	add(said.more.map((g) => ({ heading: g.heading, titles: g.titles.flatMap((n) => said.titles[n - 1] ?? []) })), FEWEST_PICKED, groups.length ? 2 : MOST_GROUPS);
	return groups;
}
