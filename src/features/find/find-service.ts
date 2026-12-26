// A search that names something: a title, or someone in one. Anything that reads like a description isn't one.
import type { AppDeps } from "../../app/deps.ts";
import { SERVICES } from "../../shared/services.ts";
import { searchable } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { personNamed, titlesNamed, titlesWith } from "../catalogue/search-repository.ts";

/** `off`: more of them that are only on services that are switched off. */
export interface Matches { person: string | null; titles: Card[]; off: Card[] }

const LONGEST_NAME = 9, MOST_OFF = 12;
/** Words people use to describe, that few names have. */
const DESCRIBING = /\b(something|anything|funny|scary|sad|happy|light|kids?|children|family|year olds?|under|less than|about|like|similar|with|movies?|films?|shows?|series|hours?|minutes?|tonight|good|best|new|recent|feel good|wholesome|clever)\b/;
/** "Adam Sandler movies" */
const WORK = /^(.+?) (?:(movies?|films?)|(?:tv )?(?:shows?|series))$/;

export async function directMatches(deps: AppDeps, asked: string, services: string[]): Promise<Matches | null> {
	const q = searchable(asked), words = q.split(" ").length, now = deps.now();
	if (!q || words > LONGEST_NAME) return null;
	const others = SERVICES.map((s) => s.id).filter((id) => !services.includes(id));
	/** What `find` finds on their services, and what's only on the rest. */
	const both = async (find: (on: string[]) => Promise<Card[]>) => {
		const [titles, elsewhere] = await Promise.all([find(services), others.length ? find(others) : []]);
		return { titles, off: elsewhere.filter((t) => !titles.some((x) => x.id === t.id)).slice(0, MOST_OFF) };
	};
	const named = await both((on) => titlesNamed(deps.db, q, on, now)), titles = named.titles;
	const called = (t: Card) => searchable(t.name) === q;
	if (titles.some(called) || named.off.some(called)) return { person: null, ...named };
	const [, theirs, films] = q.match(WORK) ?? [], maker = theirs ? await personNamed(deps.db, theirs) : null;
	if (maker && maker.search === theirs) return { person: maker.name, ...(await both(async (on) => (await titlesWith(deps.db, maker.search, on, now)).filter((t) => (t.kind === "movie") === Boolean(films)))) };
	const describes = DESCRIBING.test(q);
	const person = describes ? null : await personNamed(deps.db, q);
	// A full name is that person. Part of one ("tom") only counts when no title has it.
	if (person && (person.search === q || !titles.length)) return { person: person.name, ...(await both((on) => titlesWith(deps.db, person.search, on, now))) };
	return titles.length && !(describes && words > 1) ? { person: null, ...named } : null;
}
