// The titles the AI picks from, all on services that are on: the one the question hints at, then ones it's like, ones
// close in meaning, and popular ones that fit.
import type { AppDeps } from "../../app/deps.ts";
import { searchable } from "../../shared/words.ts";
import { type Card, listCards, type Wanted } from "../catalogue/catalogue-repository.ts";
import { personNamed, titlesCalled, titlesWith } from "../catalogue/search-repository.ts";
import type { Filters } from "./ask-prompts.ts";

const BY_NAME = 12, BY_MEANING = 18, BY_FILTER = 10;
/** Children are only ever offered what's listed as one of these. */
const FOR_KIDS = ["family", "animation"];

/** `meant`: the title being quoted or described, first on the list when it's there. */
export interface Candidates { titles: Card[]; meant: Card | null }

/** `orElse` runs a part that may fail without losing the others. */
export async function candidates(deps: AppDeps, question: string, f: Filters, services: string[], orElse: <T>(part: string, work: Promise<T>, otherwise: T) => Promise<T>): Promise<Candidates> {
	const forKids = f.kids ? FOR_KIDS : undefined;
	const onServices: Wanted = { services, now: deps.now(), genres: forKids, without: f.kids ? ["horror", "war", "crime"] : undefined, limit: 100 };
	const strict: Wanted = {
		...onServices, kind: f.kind ?? undefined, maxMinutes: f.max_minutes ?? undefined, minYear: f.min_year ?? undefined, maxYear: f.max_year ?? undefined,
		without: [...f.avoid, ...(onServices.without ?? [])],
	};
	const named = async () => {
		const wanted = [...(f.means ? [f.means.name] : []), ...f.similar].map(searchable).filter(Boolean);
		if (!wanted.length) return { meant: null, similar: [] };
		const called = await titlesCalled(deps.db, wanted);
		const cards = await listCards(deps.db, { ...onServices, ids: called.map((c) => c.id) });
		const meant = f.means ? called.filter((c) => c.search === wanted[0]).sort((a, b) => yearsOff(a.year, f.means?.year) - yearsOff(b.year, f.means?.year))[0]?.id : undefined;
		return { meant: cards.find((c) => c.id === meant) ?? null, similar: await listCards(deps.db, { ...strict, ids: called.filter((c) => !meant || c.search !== wanted[0]).map((c) => c.id), limit: BY_NAME }) };
	};
	const byMeaning = async () => {
		const [values = []] = await deps.ai.embed([f.meaning ? `${question}. ${f.meaning}` : question]);
		const ids = await deps.index.closest(values, f.kind ?? undefined);
		const place = new Map(ids.map((id, i) => [id, i]));
		const found = await listCards(deps.db, { ...strict, ids });
		return found.sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)).slice(0, BY_MEANING);
	};
	const byFilter = async () => {
		const found = await listCards(deps.db, { ...strict, genres: f.genres.length ? f.genres : forKids, minRating: 60, limit: f.kids ? 60 : BY_FILTER });
		return (f.kids ? found.filter((t) => t.genres.some((g) => FOR_KIDS.includes(g))) : found).slice(0, BY_FILTER);
	};
	const { meant, similar } = await named();
	const first = meant ? [meant] : [];
	const theirs = f.person ? await withPerson(deps, f.person, strict) : [];
	if (theirs.length) return { meant, titles: once([...first, ...theirs]) };
	const [near, popular] = await Promise.all([orElse("meaning", byMeaning(), []), byFilter()]);
	return { meant, titles: once([...first, ...similar, ...near, ...popular]) };
}

const once = (titles: Card[]): Card[] => [...new Map(titles.map((t) => [t.id, t])).values()];
/** Two films can share a name: the one nearest the year is meant. */
const yearsOff = (year: number | null, wanted: number | null | undefined): number => (year && wanted ? Math.abs(year - wanted) : 0);

/** What someone named in the question is in, of what fits it. None when they aren't known: the rest of the question still counts. */
async function withPerson(deps: AppDeps, name: string, strict: Wanted): Promise<Card[]> {
	const q = searchable(name), person = q ? await personNamed(deps.db, q) : null;
	if (person?.search !== q) return [];
	const ids = (await titlesWith(deps.db, q, strict.services, strict.now, 100)).map((t) => t.id);
	return listCards(deps.db, { ...strict, ids, limit: BY_MEANING });
}
