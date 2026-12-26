// Whether the question says young children are watching: their list doesn't depend on the AI having read it.

/** Up to this age counts as a child. */
const OLDEST = 12;
const NOT_THERE = [
	/\b(without|no|not|away from) (the |any |our |my )?(kids|children|little ones?|toddlers?)\b/gi,
	/\b(kids|children|little ones?|toddlers?)( are|'re| is| have| has)?( all| finally)? (in bed|asleep|sleeping|gone|away|out|at)\b/gi,
	/\bteen(age|aged)? (kids|children)\b/gi,
];
const CHILDREN = /\b(kids|children|toddlers?|pre-?schoolers?|little ones?|kid[- ]friendly|(my|our) (kid|child))\b/i;
const AGES = [
	/((?:\d{1,2}(?:\s*(?:,|&|and|or|to|-)\s*|[\s-]*))+)(?:(?:years?|yrs?)[\s-]*olds?|y\/?o)\b/gi,
	/\b(?:son|daughter|boy|girl|nephew|niece|grandson|granddaughter|he|she)(?:'s| is| just turned| turns| turning| who's| aged)+ (\d{1,2})\b(?! ?(?:%|hours?|hrs?|min))/gi,
];

export function childrenWatching(question: string): boolean {
	const said = NOT_THERE.reduce((text, away) => text.replace(away, " "), question);
	const ages = AGES.flatMap((age) => [...said.matchAll(age)]).flatMap((m) => (m[1] ?? "").match(/\d{1,2}/g) ?? []).map(Number);
	return CHILDREN.test(said) || ages.some((age) => age <= OLDEST);
}
