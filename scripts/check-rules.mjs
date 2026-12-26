// Development standards, the mechanical ones (scripts/rules.mjs), over src/ and the page scripts. Run by npm run check.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { commentProblems, scriptProblems, sourceProblems } from "./rules.mjs";

const walk = (dir, wanted, files = []) => {
	for (const name of readdirSync(dir)) {
		if (name === "node_modules" || name.startsWith(".")) continue;
		const path = join(dir, name);
		if (statSync(path).isDirectory()) walk(path, wanted, files);
		else if (wanted(name)) files.push(relative(".", path));
	}
	return files;
};
const sources = walk("src", (n) => n.endsWith(".ts") && !n.endsWith(".d.ts"));
const scripts = walk("public", (n) => n.endsWith(".js") || n.endsWith(".mjs")).filter((p) => !p.startsWith("public/vendor/"));
const problems = [
	...sources.flatMap((p) => sourceProblems(p, readFileSync(p, "utf8"))),
	...scripts.flatMap((p) => scriptProblems(p, readFileSync(p, "utf8"))),
	...[...sources, ...scripts, ...walk("tests", (n) => n.endsWith(".ts"))].flatMap((p) => commentProblems(p, readFileSync(p, "utf8"))),
];
for (const p of problems) console.error(`FAIL ${p}`);
console.log(`check-rules: ${sources.length} source files and ${scripts.length} page scripts checked`);
process.exit(problems.length ? 1 : 0);
