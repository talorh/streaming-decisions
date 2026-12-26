// A search that names something: a title, or someone in one. Anything that reads like a description isn't one.
import type { AppDeps } from "../../app/deps.ts";
import { searchable } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { personNamed, titlesNamed, titlesWith } from "../catalogue/search-repository.ts";

export interface Matches { person: string | null; titles: Card[] }

const LONGEST_NAME = 9;
/** Words people use to describe, that few names have. */
const DESCRIBING = /\b(something|anything|funny|scary|sad|happy|light|kids?|children|family|year olds?|under|less than|about|like|similar|with|movies?|films?|shows?|series|hours?|minutes?|tonight|good|best|new|recent|feel good|wholesome|clever)\b/;

export async function directMatches(deps: AppDeps, asked: string, services: string[]): Promise<Matches | null> {
	const q = searchable(asked), words = q.split(" ").length, now = deps.now();
	if (!q || words > LONGEST_NAME) return null;
	const titles = await titlesNamed(deps.db, q, services, now);
	if (titles.some((t) => searchable(t.name) === q)) return { person: null, titles };
	const describes = DESCRIBING.test(q);
	const person = describes ? null : await personNamed(deps.db, q);
	// A full name is that person. Part of one ("tom") only counts when no title has it.
	if (person && (person.search === q || !titles.length)) return { person: person.name, titles: await titlesWith(deps.db, person.search, services, now) };
	return titles.length && !(describes && words > 1) ? { person: null, titles } : null;
}
