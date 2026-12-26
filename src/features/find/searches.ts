// The searches the AI can use (skills.ts) and the first list is made with (candidates.ts). Whatever is asked for, only
// titles on services that are on come back, and only family ones when children are watching: that's decided here, not by
// the AI.
import type { AppDeps } from "../../app/deps.ts";
import { searchable } from "../../shared/words.ts";
import { type Card, listCards, type Wanted } from "../catalogue/catalogue-repository.ts";
import { personNamed, seriesOf, titlesCalled, titlesWith } from "../catalogue/search-repository.ts";
import type { Filters } from "./ask-prompts.ts";

/** Children are only ever offered what's listed as one of these, and none of the others. */
const FOR_KIDS = ["family", "animation"], NOT_FOR_KIDS = ["horror", "war", "crime"];

/** Years the AI can be out by. */
const SAME_ERA = 5;

export type Searches = ReturnType<typeof searchesFor>;

export function searchesFor(deps: AppDeps, f: Filters, services: string[]) {
	const forKids = f.kids ? FOR_KIDS : undefined;
	const allowed: Wanted = { services, now: deps.now(), genres: forKids, without: f.kids ? NOT_FOR_KIDS : undefined, limit: 100 };
	/** What's allowed, and fits the rest of what they said. */
	const fits: Wanted = {
		...allowed, kind: f.kind ?? undefined, maxMinutes: f.max_minutes ?? undefined, minYear: f.min_year ?? undefined, maxYear: f.max_year ?? undefined,
		without: [...f.avoid, ...(allowed.without ?? [])],
	};
	/** These ids that `wanted` lets through, in the order given. */
	const inOrder = async (ids: string[], wanted: Wanted, most: number): Promise<Card[]> => {
		if (!ids.length) return [];
		const place = new Map(ids.map((id, i) => [id, i]));
		return (await listCards(deps.db, { ...wanted, ids })).sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)).slice(0, most);
	};
	const series = async (t: Card, most: number) => inOrder(await seriesOf(deps.db, t.id, searchable(t.name)), allowed, most);

	return {
		/** Titles called exactly this, the nearest to the year first. One from another era only shares the name. */
		async called(name: string, year: number | null = null): Promise<Card[]> {
			const off = (y: number | null) => (y && year ? Math.abs(y - year) : 0);
			const found = (await titlesCalled(deps.db, [searchable(name)])).filter((t) => off(t.year) <= SAME_ERA).sort((a, b) => off(a.year) - off(b.year));
			return inOrder(found.map((t) => t.id), allowed, 3);
		},
		async anyOf(names: string[], most: number): Promise<Card[]> {
			return inOrder((await titlesCalled(deps.db, names.map(searchable).filter(Boolean))).map((t) => t.id), fits, most);
		},
		series,
		/** What someone is in or made. None when nobody has that whole name. */
		async person(name: string, most: number): Promise<Card[]> {
			const q = searchable(name), person = q ? await personNamed(deps.db, q) : null;
			if (person?.search !== q) return [];
			return inOrder((await titlesWith(deps.db, q, services, deps.now(), 100)).map((t) => t.id), fits, most);
		},
		async about(text: string, most: number): Promise<Card[]> {
			const [values = []] = await deps.ai.embed([text]);
			return inOrder(await deps.index.closest(values, f.kind ?? undefined), fits, most);
		},
		/** The most popular that are any good, in any of these genres. */
		async popular(genres: string[], most: number): Promise<Card[]> {
			const found = await listCards(deps.db, { ...fits, genres: genres.length ? genres : forKids, minRating: 60, limit: f.kids ? 100 : most });
			return (f.kids ? found.filter((t) => t.genres.some((g) => FOR_KIDS.includes(g))) : found).slice(0, most);
		},
	};
}
