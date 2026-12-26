// What the question is asking for. The AI reads it twice at once: a joke or a misspelt quote is worked out by one
// reading in six or so differently, and one reading can take far longer than the other.
import type { AppDeps } from "../../app/deps.ts";
import { searchable } from "../../shared/words.ts";
import { type Filters, filtersSchema, READ } from "./ask-prompts.ts";

/** `sure`: both readings named the same title. */
export interface Reading { filters: Filters; sure: boolean }

const WAIT_FOR_SECOND_MS = 10_000, WORDS = 500;

export async function readQuestion(deps: AppDeps, question: string): Promise<Reading> {
	const read = async (which: 0 | 1) => ({ which, filters: filtersSchema.parse(await deps.ai.json(READ, question, WORDS, true)) });
	const readings = [read(0), read(1)] as const;
	const first = await Promise.any(readings);
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), WAIT_FOR_SECOND_MS); });
	// Non-fatal: the first reading is enough to go on.
	const missed = (err: unknown) => { console.warn(JSON.stringify({ event: "second_reading_missed", error: String(err) })); return null; };
	const second = await Promise.race([readings[first.which === 0 ? 1 : 0].catch(missed), late]).finally(() => clearTimeout(timer));
	return second ? together(first.filters, second.filters) : { filters: first.filters, sure: false };
}

/** The first reading, with the second's guesses at the title beside its own. */
function together(a: Filters, b: Filters): Reading {
	const sure = a.means !== null && b.means !== null && searchable(a.means.name) === searchable(b.means.name);
	const guesses = [...(b.means && !sure ? [b.means.name] : []), ...a.similar, ...b.similar];
	return { sure, filters: { ...a, means: a.means ?? b.means, similar: [...new Set(guesses)].slice(0, 12), kids: a.kids || b.kids, person: a.person ?? b.person, like: a.like ?? b.like, skills: [...new Set([...a.skills, ...b.skills])], avoid: [...new Set([...a.avoid, ...b.avoid])] } };
}
