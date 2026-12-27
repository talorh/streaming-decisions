// Titles the AI names from what it knows, a line each: half the words of JSON, so twice as fast, and a stray character
// spoils one line, not the answer.
export interface Named { name: string; year: number | null }

/** How a prompt asks for them. */
export const AS_LINES = "Answer with one title a line and nothing else: its name, a bar, and its year, as in\nThe Castle | 1997";

const LINE = /^\s*(?:\d+[.)]\s+|[-*•]\s+)?(.{1,150}?)\s*\|\s*(\d{4})?/;

export function namedIn(text: string): Named[] {
	const titles = text.split("\n").flatMap((line) => { const m = LINE.exec(line); return m?.[1] ? [{ name: m[1].replace(/^\*+|\*+$/g, ""), year: m[2] ? Number(m[2]) : null }] : []; });
	if (!titles.length) throw new Error("Workers AI named no titles");
	return titles;
}
