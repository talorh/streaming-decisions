// The rows under the matches: the AI's (more-ideas.ts) and a star's. When those are few, as good films aren't always on
// their services, the rest of what the AI named, then what's like the best match.
import type { AppDeps } from "../../app/deps.ts";
import { genreName } from "../../shared/genres.ts";
import { clip, noDashes, searchable } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { requireTitle } from "../catalogue/title-repository.ts";
import { chosenLists, STAR_ROW } from "../title/like-lists.ts";
import { moreLike, overlap } from "../title/more-like.ts";
import type { Pick } from "./ask-service.ts";
import { type Arranged, type Idea, starRow } from "./more-ideas.ts";
import { orElse } from "./or-else.ts";
import type { Searches } from "./searches.ts";

/** Others they might like, and what connects them to the question. */
export interface Group { heading: string; titles: Card[] }
/** `about`: the title they mean, or want others like. */
interface Around { picks: Pick[]; about: Card | null; known: Card[]; liked: Card | null; services: string[]; home: string }

const MOST = 3, ENOUGH = 2, IN_A_GROUP = 8, FEWEST = 3, STRONG = 70, FROM = 40;
/** Without the AI to vouch for it, a title has to be well liked. */
const LIKED = 60, SAME_SORT = 0.5;

/** Without anything in `above` or an earlier group, by name as a film and its series look the same, or a group left with too few. */
function grouped(from: Idea[], above: Card[]): Group[] {
	const shown = new Set(above.map((t) => searchable(t.name))), groups: Group[] = [];
	for (const g of from) {
		const fresh = g.titles.filter((t, i, all) => !shown.has(searchable(t.name)) && all.findIndex((x) => searchable(x.name) === searchable(t.name)) === i).slice(0, IN_A_GROUP);
		if (fresh.length < FEWEST || groups.length === MOST) continue;
		for (const t of fresh) shown.add(searchable(t.name));
		groups.push({ heading: clip(noDashes(g.heading), 60), titles: fresh });
	}
	return groups;
}

/** The rows with a star's, second: the lead that two strong matches share, or the one the AI says stands out in the title the question is about. */
async function withStar(search: Searches, { rows, star }: Arranged, { picks, about, known }: Around): Promise<Idea[]> {
	const strong = picks.filter((p) => (p.fit ?? 0) >= STRONG).map((p) => p.title), best = strong[0], lead = best?.cast[0];
	const theirs = star !== null && about?.cast.slice(0, 2).some((p) => searchable(p) === searchable(star));
	const name = lead && strong.slice(1).some((t) => t.cast[0] === lead) ? lead : theirs ? star : null, like = theirs ? about : best;
	if (!name || !like) return rows;
	const [first, ...rest] = rows;
	return [...(first ? [first] : []), ...(await starRow(search, name, like, new Set(known.map((t) => t.id)))), ...rest];
}

/** The best match's "More like this", kept to what fits the rest of what they said. Its star is only the reason when withStar says so. */
async function likeBest(deps: AppDeps, search: Searches, best: Card, services: string[], home: string): Promise<Idea[]> {
	const rows = (await chosenLists(deps, await requireTitle(deps.db, best.id, deps.now()), services, home)) ?? [];
	return Promise.all(rows.filter((r) => !r.heading?.startsWith(STAR_ROW)).map(async (r) => ({ heading: r.heading ?? `More like ${best.name}`, titles: await search.fitting(r.cards.map((c) => c.id)) })));
}

/** What the catalogue itself says is like the best match, and what people rate highly of its sort. */
async function nearBest(deps: AppDeps, search: Searches, best: Card, services: string[]): Promise<Idea[]> {
	const [like, sort] = [await moreLike(deps, await requireTitle(deps.db, best.id, deps.now()), services), best.genres[0]];
	const rated = sort ? (await search.popular([sort], FROM)).filter((t) => t.kind === best.kind && overlap(best.genres, t.genres) >= SAME_SORT).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)) : [];
	return [{ heading: `Close to ${best.name}`, titles: await search.fitting(like.filter((c) => (c.rating ?? 0) >= LIKED && overlap(best.genres, c.genres) >= SAME_SORT).map((c) => c.id)) }, ...(sort ? [{ heading: `Highly rated: ${genreName(sort).toLowerCase()}`, titles: rated }] : [])];
}

export async function otherIdeas(deps: AppDeps, search: Searches, ideas: Arranged, around: Around): Promise<Group[]> {
	const { picks, known, liked, services, home } = around;
	const above = [...picks.map((p) => p.title), ...(liked ? [liked] : [])], best = picks[0]?.title;
	const all = await orElse("star", withStar(search, ideas, around), ideas.rows);
	// What the AI named for the question and didn't put in a row still suits it.
	const rest = grouped(all, above).length < ENOUGH ? [...all, { heading: "More along those lines", titles: known }] : all;
	const groups = grouped(rest, above);
	if (groups.length >= ENOUGH || !best) return groups;
	const names = new Set(rest.map((i) => i.heading));
	const more = [...rest, ...(await orElse("like best", likeBest(deps, search, best, services, home), [])).filter((l) => !names.has(l.heading))];
	const enough = grouped(more, above);
	// The last resort needs no AI, so there's always something under the matches.
	return enough.length >= ENOUGH ? enough : grouped([...more, ...(await orElse("near best", nearBest(deps, search, best, services), []))], above);
}
