// The first list the AI picks from: the title the question hints at and its series, then what the skills for this kind of
// question look for, ones the AI thought of, ones close in meaning, and popular ones that fit.
import type { Card } from "../catalogue/catalogue-repository.ts";
import type { Filters } from "./ask-prompts.ts";
import type { OrElse } from "./or-else.ts";
import { look, once } from "./pick-titles.ts";
import type { Searches } from "./searches.ts";
import { SKILLS, type SkillId } from "./skills.ts";

const BY_NAME = 12, BY_PERSON = 18, BY_MEANING = 18, BY_FILTER = 10, IN_SERIES = 6;

/** `meant`: the title being quoted or described, first on the list when it's there. `series`: its sequels and the like, next. */
export interface Candidates { titles: Card[]; meant: Card | null; series: Card[] }

export async function candidates(search: Searches, question: string, f: Filters, skills: SkillId[], orElse: OrElse): Promise<Candidates> {
	const meant = f.means ? ((await search.called(f.means.name, f.means.year))[0] ?? null) : null;
	const [series, similar, theirs] = await Promise.all([meant ? search.series(meant, IN_SERIES) : [], search.anyOf(f.similar, BY_NAME), f.person ? search.person(f.person, BY_PERSON) : []]);
	const anchor = meant ?? (f.like ? ((await search.called(f.like.name, f.like.year))[0] ?? null) : null);
	const looks = skills.flatMap((id) => SKILLS[id].start(f, anchor));
	const bySkill = (await Promise.all(looks.map((l) => orElse("skill", look(search, l).then((x) => x.found), [])))).flat();
	const sequels = !meant && anchor ? await search.series(anchor, IN_SERIES) : [];
	const first = [...(meant ? [meant] : []), ...series, ...sequels];
	if (theirs.length) return { meant, series, titles: once([...first, ...theirs]) };
	const [near, popular] = await Promise.all([orElse("meaning", search.about(f.meaning ? `${question}. ${f.meaning}` : question, BY_MEANING), []), search.popular(f.genres, BY_FILTER)]);
	return { meant, series, titles: once([...first, ...bySkill, ...similar, ...near, ...popular]) };
}
