// The AI choosing, with the skills for this kind of question (skills.ts): it picks from the list, or first searches to add to it when it knows of something better.
// What it finds joins the same numbered list, so it still can't offer a title that isn't there.
import type { AppDeps } from "../../app/deps.ts";
import { genreName, isGenre } from "../../shared/genres.ts";
import { onTheList } from "../../shared/on-the-list.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import { listLines, type Look, PICK, pickSchema } from "./ask-prompts.ts";
import type { OrElse } from "./or-else.ts";
import type { Searches } from "./searches.ts";

/** Each round of searching is another wait for the family. */
const ROUNDS = 2, SEARCH_UNTIL_MS = 20_000, LOOKS = 4, A_LOOK = 10, WORDS = 1200;

export async function look(search: Searches, l: Look): Promise<{ what: string; found: Card[] }> {
	if (l.title) {
		const [title] = await search.called(l.title, l.year);
		return { what: `title "${l.title}"`, found: title ? [title, ...(await search.series(title, A_LOOK - 1))] : [] };
	}
	if (l.person) return { what: `person "${l.person}"`, found: await search.person(l.person, A_LOOK) };
	if (l.about) return { what: `about "${l.about}"`, found: await search.about(l.about, A_LOOK) };
	if (l.genre && isGenre(l.genre)) return { what: `genre ${genreName(l.genre)}`, found: await search.popular([l.genre], A_LOOK) };
	return { what: "nothing it could look for", found: [] };
}

export interface Picked { title: Card; fit: number; why: string }

/** `began`: when the family asked; a slow start leaves no time to search more. `titles`: the list as it ended up. */
export async function pickTitles(deps: AppDeps, search: Searches, asked: string, start: Card[], began: number, orElse: OrElse): Promise<{ picks: Picked[]; titles: Card[] }> {
	let titles = start;
	const searched: string[] = [];
	for (let round = 0; ; round++) {
		const last = round === ROUNDS || deps.now().getTime() - began > SEARCH_UNTIL_MS;
		const said = pickSchema.parse(await deps.ai.json(PICK, [asked, searched.length ? `\nYour searches:\n${searched.join("\n")}` : "", last ? "\nNo more searching: pick now." : "", `\nThe list:\n${listLines(titles) || "(empty)"}`].join("\n"), WORDS));
		if (last && said.look.length) throw new Error("The AI kept searching and never picked");
		if (last || !said.look.length) return { picks: said.picks.flatMap(({ title, fit, why }) => { const t = onTheList(titles, title); return t ? [{ title: t, fit, why }] : []; }), titles };
		const done = await Promise.all(said.look.slice(0, LOOKS).map((l) => orElse("search", look(search, l), { what: "a search that failed", found: [] })));
		titles = once([...titles, ...done.flatMap((d) => d.found)]);
		for (const d of done) searched.push(`${d.what}: ${d.found.length ? `numbers ${d.found.map((t) => titles.findIndex((x) => x.id === t.id) + 1).join(", ")}` : "none on their services"}`);
		console.log(JSON.stringify({ event: "ai_searched", round: round + 1, searches: done.length, titles: titles.length }));
	}
}

export const once = (titles: Card[]): Card[] => [...new Map(titles.map((t) => [t.id, t])).values()];
