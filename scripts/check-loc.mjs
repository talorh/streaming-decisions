// Development standards §1: source files soft cap 140 lines, hard cap 160 (tests, docs, migrations, vendored files excluded).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isCodeFile, LOC_ROOTS } from "./rules.mjs";

const SOFT = 140, HARD = 160;
const files = [];
const walk = (dir) => {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) { if (name !== "node_modules" && !name.startsWith(".")) walk(path); }
		else if (isCodeFile(name)) files.push(path);
	}
};
LOC_ROOTS.forEach(walk);
let failed = false;
for (const file of files) {
	const text = readFileSync(file, "utf8");
	const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
	if (lines > HARD) { console.error(`FAIL ${file}: ${lines} lines (hard cap ${HARD})`); failed = true; }
	else if (lines > SOFT) console.warn(`WARN ${file}: ${lines} lines (soft cap ${SOFT})`);
}
console.log(`check-loc: ${files.length} files checked`);
process.exit(failed ? 1 : 0);
