// The first list the AI picks from: the title the question hints at and its series, then what the skills for this kind of
// question look for, ones the AI thought of, ones close in meaning, and popular ones that fit.
import type { Card } from "../catalogue/catalogue-repository.ts";
import type { Filters } from "./ask-prompts.ts";
import type { OrElse } from "./or-else.ts";
import { look, once } from "./pick-titles.ts";
import type { Searches } from "./searches.ts";
import { SKILLS, type SkillId } from "./skills.ts";

const BY_NAME = 12, BY_PERSON = 18, BY_MEANING = 18, BY_FILTER = 10, IN_SERIES = 6;

/** `meant`: the title being quoted or described, first on the list when it's there. `series`: its sequels and the like, next. `liked`: the one they want others like. */
export interface Candidates { titles: Card[]; meant: Card | null; series: Card[]; liked: Card | null }

/** `known`: what the AI named for the question that's there. */
export async function candidates(search: Searches, question: string, f: Filters, skills: SkillId[], known: Promise<Card[]>, orElse: OrElse): Promise<Candidates> {
	const meant = f.means ? ((await search.called(f.means.name, f.means.year))[0] ?? null) : null;
	const [series, similar, theirs] = await Promise.all([meant ? search.series(meant, IN_SERIES) : [], search.anyOf(f.similar, BY_NAME), f.person ? search.person(f.person, BY_PERSON) : []]);
	const liked = f.like ? ((await search.called(f.like.name, f.like.year))[0] ?? null) : null, anchor = meant ?? liked;
	const looks = skills.flatMap((id) => SKILLS[id].start(f, anchor));
	const bySkill = (await Promise.all(looks.map((l) => orElse("skill", look(search, l).then((x) => x.found), [])))).flat();
	const sequels = !meant && anchor ? await search.series(anchor, IN_SERIES) : [];
	const first = [...(meant ? [meant] : []), ...series, ...sequels];
	/** Each once, without the one they want others like. */
	const listed = (titles: Card[]) => once(titles).filter((t) => t.id === meant?.id || t.id !== liked?.id);
	if (theirs.length) return { meant, series, liked, titles: listed([...first, ...theirs]) };
	const [named, near, popular] = await Promise.all([known, orElse("meaning", search.about(f.meaning ? `${question}. ${f.meaning}` : question, BY_MEANING), []), search.popular(f.genres, BY_FILTER)]);
	return { meant, series, liked, titles: listed([...first, ...similar, ...named, ...bySkill, ...near, ...popular]) };
}
