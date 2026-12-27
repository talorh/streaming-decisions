// "More like this": the AI names what a title's fans love next, those join the closest stories, people and series in the
// catalogue (more-like.ts), and the AI chooses from them. It's done over every service and kept, so only the first
// visitor waits, and each sees what's on their own services. Without the AI, it's the scored list.
import type { AppDeps } from "../../app/deps.ts";
import { onTheList } from "../../shared/on-the-list.ts";
import { SERVICES } from "../../shared/services.ts";
import { clip, noDashes, searchable } from "../../shared/words.ts";
import { type Card, listCards } from "../catalogue/catalogue-repository.ts";
import { titlesCalled, titlesWith } from "../catalogue/search-repository.ts";
import type { Title } from "../catalogue/title-repository.ts";
import { orElse } from "../find/or-else.ts";
import { countUse } from "../find/usage-repository.ts";
import { CHECK, checkedSchema, CHOOSE, chosenSchema, describeTitle, listLines, NAME } from "./like-prompts.ts";
import { type LikeRow, savedRows, saveRows } from "./like-repository.ts";
import { likeness, moreLike } from "./more-like.ts";
import { namedIn } from "./named-lines.ts";

export interface LikeCards { heading: string | null; cards: Card[] }
export const STAR_ROW = "More with ";
const EVERY_SERVICE = SERVICES.map((s) => s.id);
/** New lists a day, for everyone and for one home: what the AI can cost has a ceiling, and nobody can use it all. */
export const LISTS_A_DAY = 300, LISTS_A_HOME = 100;
/** Someone being interviewed isn't their work. */
const ASIDES = ["documentary", "talk", "reality", "news"];
const MOST_NAMED = 30, SAME_ERA = 3, SCORED = 45, WORDS = 1200, FEWEST_IN_A_ROW = 3, IN_STAR_ROW = 12;

/** The ones the AI names that are in the catalogue, in its order. */
async function named(deps: AppDeps, t: Title): Promise<string[]> {
	const titles = (await deps.ai.lines(NAME, describeTitle(t), WORDS, namedIn, { second: true })).slice(0, MOST_NAMED);
	const found = await titlesCalled(deps.db, titles.map((x) => searchable(x.name)));
	const off = (x: { year: number | null }, y: { year: number | null }) => (x.year && y.year ? Math.abs(x.year - y.year) : 0);
	return titles.flatMap((x) => found.filter((f) => f.search === searchable(x.name) && off(f, x) <= SAME_ERA).sort((a, b) => off(a, x) - off(b, x)).slice(0, 1).map((f) => f.id));
}

/** The rows without the ones a second look says don't belong. The first always keeps something. */
async function checked(deps: AppDeps, t: Title, rows: LikeRow[], list: Card[]): Promise<LikeRow[]> {
	const byId = new Map(list.map((c) => [c.id, c])), order = rows.flatMap((r) => r.ids.flatMap((id) => byId.get(id) ?? []));
	const lines = rows.map((r, i) => {
		const before = rows.slice(0, i).reduce((n, x) => n + x.ids.length, 0);
		return `Row: ${r.heading ?? "More like this"}\n${listLines(r.ids.flatMap((id) => byId.get(id) ?? []), before)}`;
	}).join("\n\n");
	const { drop } = await orElse("like: checking", deps.ai.json(CHECK, `The title: ${describeTitle(t)}\n\n${lines}`, WORDS, { second: true }).then((x) => checkedSchema.parse(x)), { drop: [] });
	const out = new Set(drop.map((d) => onTheList(order, d)?.id));
	return rows.map((r, i) => { const ids = r.ids.filter((id) => !out.has(id)); return { ...r, ids: i === 0 && !ids.length ? r.ids : ids }; });
}

/** What else the star is really in: the cast lists say, as the AI can be wrong about that. */
async function starRow(deps: AppDeps, t: Title, star: string | null, used: Set<string>): Promise<LikeRow[]> {
	const name = [...t.cast, ...t.directors].find((p) => star && searchable(p) === searchable(star));
	if (!name) return [];
	const sameSort = (c: Card) => ASIDES.some((g) => c.genres.includes(g) && t.genres.includes(g));
	const cards = (await titlesWith(deps.db, searchable(name), EVERY_SERVICE, deps.now(), 60)).filter((c) => c.id !== t.id && !used.has(c.id) && (c.forKids || !t.forKids) && (sameSort(c) || !ASIDES.some((g) => c.genres.includes(g))))
		.sort((a, b) => likeness(t, b) - likeness(t, a)).slice(0, IN_STAR_ROW);
	return [{ heading: `${STAR_ROW}${name}`, ids: cards.map((c) => c.id) }];
}

async function choose(deps: AppDeps, t: Title): Promise<LikeRow[]> {
	const [ids, scored] = await Promise.all([orElse("like: naming", named(deps, t), []), moreLike(deps, t, EVERY_SERVICE, SCORED)]);
	const place = new Map(ids.map((id, i) => [id, i]));
	const known = (await listCards(deps.db, { services: EVERY_SERVICE, now: deps.now(), forKids: t.forKids, ids, limit: 40 })).sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
	const list = [...new Map([...known, ...scored].map((c) => [c.id, c])).values()].filter((c) => c.id !== t.id);
	if (!list.length) return [];
	const said = chosenSchema.parse(await deps.ai.json(CHOOSE, `The title: ${describeTitle(t)}\n\nThe list:\n${listLines(list)}`, WORDS));
	// Rows about people are made from the cast lists instead.
	const people = [...t.cast, ...t.directors].map(searchable), aboutSomeone = (heading: string) => people.some((p) => searchable(heading).includes(p));
	const used = new Set<string>();
	const take = (said: unknown[]) => said.flatMap((x) => { const id = onTheList(list, x)?.id; if (!id || used.has(id)) return []; used.add(id); return [id]; });
	const [closest, ...rows] = await checked(deps, t, [{ heading: null, ids: take(said.closest) }, ...said.rows.filter((r) => !aboutSomeone(r.heading)).map((r) => ({ heading: clip(noDashes(r.heading), 50), ids: take(r.titles) }))], list);
	// An empty first row would be kept for a fortnight.
	return closest?.ids.length ? [closest, ...(await starRow(deps, t, said.star, new Set([closest, ...rows].flatMap((r) => r.ids)))), ...rows] : [];
}

/** Their services' part of each row. One left with too few isn't shown: its titles were chosen for its heading. */
async function onTheirs(deps: AppDeps, rows: LikeRow[], services: string[]): Promise<LikeCards[]> {
	const cards = new Map((await listCards(deps.db, { services, now: deps.now(), ids: rows.flatMap((r) => r.ids), limit: 100 })).map((c) => [c.id, c]));
	const [first, ...rest] = rows.map((r) => ({ heading: r.heading, cards: r.ids.flatMap((id) => cards.get(id) ?? []) }));
	if (!first) return [];
	return [first, ...rest.filter((r) => r.cards.length >= FEWEST_IN_A_ROW)].filter((r) => r.cards.length > 0);
}

async function mayMake(deps: AppDeps, home: string): Promise<boolean> {
	if (!(await deps.askLimit.allows(home)) || (await countUse(deps.db, `like ${home}`, deps.now())) > LISTS_A_HOME) return false;
	return (await countUse(deps.db, "like", deps.now())) <= LISTS_A_DAY;
}

/** The lists the AI chose, saved or new; null when there are none, or none of it is on their services. */
export async function chosenLists(deps: AppDeps, t: Title, services: string[], home: string): Promise<LikeCards[] | null> {
	let rows = await savedRows(deps.db, t.id, deps.now());
	if (!rows) {
		if (!(await mayMake(deps, home))) return null;
		rows = await orElse("like: choosing", choose(deps, t), []);
		if (!rows.length) return null;
		await saveRows(deps.db, t.id, rows, deps.now());
	}
	const theirs = await onTheirs(deps, rows, services);
	return theirs.length ? theirs : null;
}

export const likeLists = async (deps: AppDeps, t: Title, services: string[], home: string): Promise<LikeCards[]> =>
	(await chosenLists(deps, t, services, home)) ?? [{ heading: null, cards: await moreLike(deps, t, services) }];
