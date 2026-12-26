// The rows under the matches: the AI's ideas (more-ideas.ts) and a star's; when those are few, as good films aren't always on
// their services, what's like the best match; and only when there's nothing else, the groups made with the picks.
import type { AppDeps } from "../../app/deps.ts";
import { clip, noDashes } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { requireTitle } from "../catalogue/title-repository.ts";
import { chosenLists, STAR_ROW } from "../title/like-lists.ts";
import type { PickedGroup } from "./ask-prompts.ts";
import type { Pick } from "./ask-service.ts";
import { type Idea, withStar } from "./more-ideas.ts";
import { orElse } from "./or-else.ts";
import type { Searches } from "./searches.ts";

/** Others they might like, and what connects them to the question. */
export interface Group { heading: string; titles: Card[] }
interface Around { picks: Pick[]; said: { more: PickedGroup[]; titles: Card[] }; liked: Card | null; services: string[]; passId: string }

const MOST = 3, ENOUGH = 2, IN_A_GROUP = 8, FEWEST = 3, FEWEST_PICKED = 2;

/** Without anything in `above` or an earlier group, or a group left with too few. */
function grouped(from: Idea[], above: string[], fewest = FEWEST): Group[] {
	const shown = new Set(above), groups: Group[] = [];
	for (const g of from) {
		const fresh = g.titles.filter((t, i, all) => !shown.has(t.id) && all.findIndex((x) => x.id === t.id) === i).slice(0, IN_A_GROUP);
		if (fresh.length < fewest || groups.length === MOST) continue;
		for (const t of fresh) shown.add(t.id);
		groups.push({ heading: clip(noDashes(g.heading), 60), titles: fresh });
	}
	return groups;
}

/** The best match's "More like this", kept to what fits the rest of what they said. Its star is only the reason when two matches share them (withStar). */
async function likeBest(deps: AppDeps, search: Searches, best: Card, services: string[], passId: string): Promise<Idea[]> {
	const rows = (await chosenLists(deps, await requireTitle(deps.db, best.id, deps.now()), services, passId)) ?? [];
	return Promise.all(rows.filter((r) => !r.heading?.startsWith(STAR_ROW)).map(async (r) => ({ heading: r.heading ?? `More like ${best.name}`, titles: await search.fitting(r.cards.map((c) => c.id)) })));
}

export async function otherIdeas(deps: AppDeps, search: Searches, ideas: Idea[], { picks, said, liked, services, passId }: Around): Promise<Group[]> {
	const above = [...picks.map((p) => p.title.id), ...(liked ? [liked.id] : [])], best = picks[0]?.title;
	const all = await orElse("star", withStar(search, ideas, picks), ideas);
	const groups = grouped(all, above);
	if (groups.length >= ENOUGH) return groups;
	const like = best ? await orElse("like best", likeBest(deps, search, best, services, passId), []) : [];
	const names = new Set(all.map((i) => i.heading));
	const filled = grouped([...all, ...like.filter((l) => !names.has(l.heading))], above);
	return filled.length ? filled : grouped(said.more.map((g) => ({ heading: g.heading, titles: g.titles.flatMap((n) => said.titles[n - 1] ?? []) })), above, FEWEST_PICKED);
}
