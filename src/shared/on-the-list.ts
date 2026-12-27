// The AI chooses from numbered lists, and now and then writes the number of the line above or below. So it's asked for the
// name as well, "7 The Castle", and the name decides.
import { searchable } from "./words.ts";

/** What it chose, or undefined when that isn't on the list. A number alone, or a name alone, will do. */
export function onTheList<T extends { name: string }>(list: T[], said: unknown): T | undefined {
	const text = String(said ?? "").trim(), at = Number(/^\d+/.exec(text)?.[0] ?? 0), numbered = list[at - 1];
	if (/^\d+\.?$/.test(text)) return numbered;
	const names = [text.replace(/^\d+[.:)]?\s+/, ""), text].flatMap((n) => [n, n.replace(/\s*\([^)]*\)?$/, "")]).map(searchable);
	const called = (t: T | undefined) => t !== undefined && names.includes(searchable(t.name));
	return called(numbered) ? numbered : list.find(called);
}
