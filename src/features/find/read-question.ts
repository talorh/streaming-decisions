// What the question is asking for. The AI reads it three times at once and the first two to finish
// count: a joke or a misspelt quote is now and then worked out differently, and one reading in three goes round in circles
// on the hardest ones.
import type { AppDeps } from "../../app/deps.ts";
import { searchable } from "../../shared/words.ts";
import { type Filters, filtersSchema, READ } from "./ask-prompts.ts";

/** `sure`: both readings named the same title. */
export interface Reading { filters: Filters; sure: boolean }

const WAIT_FOR_SECOND_MS = 10_000, WORDS = 500;

export async function readQuestion(deps: AppDeps, question: string): Promise<Reading> {
	const read = async (which: number) => ({ which, filters: filtersSchema.parse(await deps.ai.json(READ, question, WORDS, true)) });
	const readings = [0, 1, 2].map(read);
	const first = await Promise.any(readings);
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), WAIT_FOR_SECOND_MS); });
	// Non-fatal: the first reading is enough to go on.
	const missed = (err: unknown) => { console.warn(JSON.stringify({ event: "second_reading_missed", error: String(err) })); return null; };
	const second = await Promise.race([Promise.any(readings.filter((_, i) => i !== first.which)).catch(missed), late]).finally(() => clearTimeout(timer));
	return second ? together(first.filters, second.filters) : { filters: first.filters, sure: false };
}

/** The first reading, with the second's guesses at the title beside its own. */
function together(a: Filters, b: Filters): Reading {
	const sure = a.means !== null && b.means !== null && searchable(a.means.name) === searchable(b.means.name);
	const guesses = [...(b.means && !sure ? [b.means.name] : []), ...a.similar, ...b.similar];
	// "Scary but not gory" can be read as wanting horror and as ruling it out: what they want wins.
	const wanted = new Set([...a.genres, ...b.genres]), avoid = [...new Set([...a.avoid, ...b.avoid])].filter((g) => !wanted.has(g));
	// When both know the title, the children only one reading saw are the ones in its story.
	return { sure, filters: { ...a, means: a.means ?? b.means, similar: [...new Set(guesses)].slice(0, 12), kids: sure ? a.kids && b.kids : a.kids || b.kids, person: a.person ?? b.person, like: a.like ?? b.like, skills: [...new Set([...a.skills, ...b.skills])], avoid } };
}
