// What the catalogue itself says is like a title: its series, then titles whose story is close, that share its genres and people. Each
// is scored, as any one of those alone gives odd company (the same star in a war film, or every popular comedy).
import type { AppDeps } from "../../app/deps.ts";
import { type Card, listCards } from "../catalogue/catalogue-repository.ts";
import { seriesOf, sharingPeople } from "../catalogue/search-repository.ts";
import type { Title } from "../catalogue/title-repository.ts";
import { orElse } from "../find/or-else.ts";

const MOST = 16;
/** What each thing in common is worth. A story's is by its place among the closest. */
const WORTH = { series: 5, story: 1.5, genres: 1.5, person: 0.35, sameKind: 0.4, rating: 0.6 };
const MOST_PEOPLE = 2;
/** Both have it or neither does, as whether it's fine for children: they decide who's in the room. */
const SETS_THE_ROOM = ["horror", "documentary"];

/** How much two lists of genres overlap, from 0 to 1. */
export function overlap(a: string[], b: string[]): number {
	const both = a.filter((g) => b.includes(g)).length;
	return both / Math.max(1, a.length + b.length - both);
}

/** How well something else someone's in goes with this one. */
export const likeness = (t: { kind: string; genres: string[] }, c: Card): number => 1.5 * overlap(t.genres, c.genres) + (c.rating ?? 40) / 100 + (c.kind === t.kind ? 0.3 : 0);

export async function moreLike(deps: AppDeps, t: Title, services: string[], most = MOST): Promise<Card[]> {
	const wanted = { services, now: deps.now(), limit: 200 };
	const [near, people, series] = await Promise.all([orElse("more like this", deps.index.like(t.id), []), sharingPeople(deps.db, t.id), seriesOf(deps.db, t.id, t.name)]);
	const [close, popular] = await Promise.all([
		listCards(deps.db, { ...wanted, ids: [...new Set([...near, ...people.keys(), ...series])] }),
		// What's left when the index can't help, or knows few that are on their services.
		t.genres.length ? listCards(deps.db, { ...wanted, kind: t.kind, genres: t.genres, minRating: 60, limit: 60 }) : [],
	]);
	const place = new Map(near.map((id, i) => [id, 1 - i / near.length]));
	const room = (x: { genres: string[]; forKids: boolean }) => [x.forKids, ...SETS_THE_ROOM.map((g) => x.genres.includes(g))].join();
	const score = (c: Card) => (series.includes(c.id) ? WORTH.series : 0) + WORTH.story * (place.get(c.id) ?? 0) + WORTH.genres * overlap(t.genres, c.genres)
		+ WORTH.person * Math.min(people.get(c.id) ?? 0, MOST_PEOPLE) + (c.kind === t.kind ? WORTH.sameKind : 0) + WORTH.rating * ((c.rating ?? 40) / 100);
	return [...new Map([...close, ...popular].map((c) => [c.id, c])).values()].filter((c) => c.id !== t.id && (series.includes(c.id) || room(c) === room(t)))
		.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s).slice(0, most).map(({ c }) => c);
}
