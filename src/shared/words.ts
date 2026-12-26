/** Text as it's searched: lower case, no accents or punctuation, single spaces ("Spider-Man: No Way" is "spider man no way"). */
export const searchable = (text: string): string =>
	text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** "1h 43m", "52m" */
export const runtimeWords = (minutes: number): string => (minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`);

export const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The AI likes a dash; the site doesn't use them. */
export const noDashes = (text: string): string => text.replace(/\s+[—–-]\s+|\s*[—–]\s*/g, ", ");

/** The text cut at a word, with an ellipsis, when it's over `max` characters. */
export function clip(text: string, max: number): string {
	if (text.length <= max) return text;
	const cut = text.slice(0, max);
	return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[\s,.;:]+$/, "")}…`;
}
