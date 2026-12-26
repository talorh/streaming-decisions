// CHANGELOG.md's newest line in plain words, which npm run release and Workers Builds send as the deploy's message.
const LINE = /^- \[(Feature|Enhancement|Fix)\] \*\*([^*]+?):\*\* (.+)$/;

/** "Find: Search takes a description", or null when the first line isn't "- [Kind] **Area:** what changed". */
export function newestChange(text) {
	const first = text.split("\n").find((l) => l.startsWith("- "));
	const m = LINE.exec(first?.trim() ?? "");
	return m ? `${m[2]}: ${m[3]}` : null;
}
