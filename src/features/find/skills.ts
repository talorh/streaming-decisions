// The AI's skills, one for each kind of thing families ask. Reading the question picks which apply (`when`); each then
// makes its own searches before the AI chooses (`start`), and tells it how to choose well (`how`).
import type { Card } from "../catalogue/catalogue-repository.ts";
import type { Filters, Look } from "./ask-prompts.ts";

export type SkillId = "clue" | "like" | "family" | "kids" | "mood" | "star" | "series";
export interface Skill { when: string; how: string; start(f: Filters, anchor: Card | null): Look[] }

const NOTHING: Look = { title: undefined, year: null, person: undefined, about: undefined, genre: undefined };
const person = (name: string): Look => ({ ...NOTHING, person: name });
const about = (text: string): Look => ({ ...NOTHING, about: text.slice(0, 300) });
const genre = (id: string): Look => ({ ...NOTHING, genre: id });
/** Around one title: its two leads, whoever made it, and stories close to its own. */
const around = (t: Card | null): Look[] => (t ? [...t.cast.slice(0, 2).map(person), about(`${t.genres.join(" and ")}: ${t.overview}`)] : []);

export const SKILLS: Record<SkillId, Skill> = {
	clue: {
		when: "a joke, a quote, a silly headline or a half remembered plot that points to one title",
		how: "The picks are the title they mean, then its sequels and prequels, and nothing else unless it fits every detail too. In the groups put what a fan of it would watch next, one reason to a group: the same star in the same kind of role; the same sort of story or hero with different people; the same humour. Don't fill every group with one star.",
		start: (_f, anchor) => around(anchor),
	},
	like: {
		when: "wants more like a title they name",
		how: "Work out what makes the named title loved: its humour, pace, warmth, stakes and hero. Match that rather than its topic. Leave the named title itself out, but its sequels are welcome. The picks are the closest in feel; the groups each take one thing they may love about it, such as its star, its kind of story or its humour.",
		start: (_f, anchor) => around(anchor),
	},
	family: {
		when: "different ages or tastes watching together: parents, teenagers, grandparents, the whole family",
		how: "Everyone in the room has to enjoy it, so the fussiest one decides: nothing that would embarrass teenagers in front of Nan, nothing babyish, nothing slow. Prefer live action adventure and comedy with jokes for grown ups too. Keep to any length they give. Use the groups for different directions, so there's something to argue over.",
		start: () => [genre("adventure"), about("a warm, funny adventure that teenagers, parents and grandparents all enjoy together")],
	},
	kids: {
		when: "children under about 12 are watching",
		how: "The youngest one decides. Leave out anything frightening, violent or with grown up themes, and anything you aren't sure of. Go by the ages they give: under 6 wants gentle, short and simple; 7 to 11 wants real stories, jokes and adventure, not preschool shows. Prefer ones parents won't mind sitting through.",
		start: (f) => [genre("family"), about(`${f.meaning} A kind, funny story for children with nothing frightening`)],
	},
	mood: {
		when: "a mood, an occasion or how they want to feel: tired, date night, a laugh, a good cry, a scare, Christmas",
		how: "Choose for how it leaves them feeling, not its genre label. Tired means easy to follow, warm and not long. Date night means both would pick it. A good cry has to earn it and end with some hope. A laugh means proper jokes, not a drama that's sometimes funny.",
		start: (f) => [about(f.meaning), ...f.genres.slice(0, 1).map(genre)],
	},
	star: {
		when: "names an actor or director whose work they want",
		how: "Only offer what that person is really in or made. Lead with what they're best loved for that suits the rest of what was said. Group the others by kind, such as their serious roles, or by who they often work with. Leave out documentaries and specials about them unless that's what was asked for.",
		start: (f) => (f.person ? [person(f.person)] : []),
	},
	series: {
		when: "wants a series to start or to binge",
		how: "Offer series only. Think about the commitment: say how many seasons there are when it matters. Prefer ones that hook you in the first episode and are strong all the way through.",
		start: (f) => [about(`A series: ${f.meaning}`), ...f.genres.slice(0, 1).map(genre)],
	},
};

export const isSkill = (id: string): id is SkillId => Object.hasOwn(SKILLS, id);

/** Two at most: more would pull the choice every way at once. */
const MOST = 2;

/** The skills for this question: what's certain from the rest of the reading first, then what the AI chose. */
export function skillsFor(f: Filters): SkillId[] {
	const certain: SkillId[] = [...(f.kids ? ["kids" as const] : []), ...(f.person ? ["star" as const] : []), ...(f.means ? ["clue" as const] : []), ...(f.like ? ["like" as const] : [])];
	return [...new Set([...certain, ...f.skills])].slice(0, MOST);
}
