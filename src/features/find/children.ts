// Whether the question says young children are watching: their list doesn't depend on the AI having read it.

/** Up to this age counts as a child. */
const OLDEST = 12;
const NOT_THERE = [
	// "After the kids go to bed", but not "before": then they're watching.
	/\b(after|once|when|while|now)( that)?( we| I)?('ve| have)?( put| got| get)?( the| my| our)? (kids|children|little ones?|toddlers?)'?((( have| has| are|'re| is)?( all| both| finally)?( gone| go| goes| get| head)?( off)?( to| in)? (bed|sleep))|(( are|'re| is| fall)?( all| both| finally)? (asleep|down))| bedtime)\b/gi,
	/\b(without|no|not|away from) (the |any |our |my )?(kids|children|little ones?|toddlers?)\b/gi,
	/\b(kids|children|little ones?|toddlers?)( are|'re| is| have| has)?( all| finally)? (in bed|asleep|sleeping|gone|away|out|at)\b/gi,
	/\bteen(age|aged)? (kids|children)\b/gi,
];
const CHILDREN = /\b(kids|children|toddlers?|pre-?schoolers?|little ones?|kid[- ]friendly|(my|our) (kid|child))\b/i;
/** Each number has to be told from the next by something, so a long run of digits is read only once. */
const AGES = [
	/(?<!\d)(\d{1,2}(?:[\s,&-]+(?:(?:and|or|to)\s+)?\d{1,2})*)[\s-]*(?:(?:years?|yrs?)[\s-]*olds?|y\/?o)\b/gi,
	/\b(?:son|daughter|boy|girl|nephew|niece|grandson|granddaughter)(?:,? (?:he|she))?(?:'s| is| just turned| turns| turning| who's| aged)+ (\d{1,2})\b(?! ?(?:%|hours?|hrs?|min|feet|foot|metres?|years older))/gi,
	// "He" and "she" can be someone in the story ("she's 8 months pregnant"), so only an age on its own counts.
	/\b(?:he|she)(?:'s| is| just turned| turns) (\d{1,2})(?= ?(?:$|[,.;!?)]|and\b|but\b|years? old\b))/gi,
];
/** Any sign of a child in the family. */
const MENTIONED = /\b(kids?|child|children|toddlers?|sons?|daughters?|nephews?|nieces?|grand(son|daughter|child|children|kids?)s?|(my|our|the) (boys?|girls?)|little ones?|bab(y|ies)|pre-?schoolers?|famil(y|ies))\b/i;

/** What they said, without any children who aren't there. Phones type a curly apostrophe. */
const present = (question: string): string => NOT_THERE.reduce((text, away) => text.replace(away, " "), question.replaceAll("’", "'"));

export function childrenWatching(question: string): boolean {
	const said = present(question);
	const ages = AGES.flatMap((age) => [...said.matchAll(age)]).flatMap((m) => (m[1] ?? "").match(/\d{1,2}/g) ?? []).map(Number);
	return CHILDREN.test(said) || ages.some((age) => age <= OLDEST);
}

/** Whether any child is mentioned who may be there: enough to go by one reading that says they're watching. */
export const childrenMentioned = (question: string): boolean => MENTIONED.test(present(question)) || childrenWatching(question);
