// A search that names something: a title, or someone in one. Anything that reads like a description isn't one.
import type { AppDeps } from "../../app/deps.ts";
import { SERVICES } from "../../shared/services.ts";
import { searchable } from "../../shared/words.ts";
import { type Card, listCards } from "../catalogue/catalogue-repository.ts";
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
		const here = new Set((await listCards(deps.db, { services, now, ids: elsewhere.map((t) => t.id), limit: elsewhere.length })).map((t) => t.id));
		return { titles, off: elsewhere.filter((t) => !here.has(t.id)).slice(0, MOST_OFF) };
	};
	const named = await both((on) => titlesNamed(deps.db, q, on, now)), titles = named.titles;
	const called = (t: Card) => searchable(t.name) === q;
	const describes = DESCRIBING.test(q) && words > 1;
	// "Scary movie" is more likely a wish than the film of that name, when the film is on a service that's off.
	if (titles.some(called) || (!describes && named.off.some(called))) return { person: null, ...named };
	const [, theirs, films] = q.match(WORK) ?? [], maker = theirs ? await personNamed(deps.db, theirs) : null;
	const work = maker?.search === theirs && maker ? await both(async (on) => (await titlesWith(deps.db, maker.search, on, now)).filter((t) => (t.kind === "movie") === Boolean(films))) : null;
	if (maker && work?.titles.length) return { person: maker.name, ...work };
	const person = DESCRIBING.test(q) ? null : await personNamed(deps.db, q);
	// A full name is that person. Part of one ("tom") only counts when no title has it.
	if (person && (person.search === q || !(titles.length || named.off.length))) return { person: person.name, ...(await both((on) => titlesWith(deps.db, person.search, on, now))) };
	return (titles.length || named.off.length) && !describes ? { person: null, ...named } : null;
}
