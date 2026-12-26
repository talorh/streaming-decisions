// The mechanical development standards (docs/development-standards.md), shared by check-loc and check-rules.
export const LOC_ROOTS = ["src", "public"];
export const isCodeFile = (name) => /\.(ts|js|mjs)$/.test(name) && !name.endsWith(".d.ts");
/** A source file's problems: re-exports, `import * as`, SQL outside repositories and jobs, env outside config, new Date(). */
export function sourceProblems(path, text) {
	const problems = [];
	if (/^export \* from|^export \{[^}]*\} from/m.test(text)) problems.push(`${path}: re-exports (no barrel files)`);
	if (/import \* as /.test(text)) problems.push(`${path}: import * as`);
	const sqlAllowed = /-repository\.ts$/.test(path) || path.startsWith("src/jobs/");
	if (!sqlAllowed && /\.prepare\(/.test(text)) problems.push(`${path}: SQL outside a repository or job`);
	if (!["src/index.ts", "src/app/config.ts", "src/app/deps.ts"].includes(path) && /\benv\.[A-Z]/.test(text)) problems.push(`${path}: reads env outside config`);
	if (path !== "src/app/deps.ts" && /new Date\(\)/.test(text)) problems.push(`${path}: new Date() for now (use deps.now())`);
	if (/\bcatch\s*(\([^)]*\))?\s*\{\s*\}/.test(text)) problems.push(`${path}: swallowed error`);
	return problems;
}

/** A page script's problems: posting to the site other than through net.js. */
export function scriptProblems(path, text) {
	if (path === "public/net.js") return [];
	return /\bfetch\(/.test(text) ? [`${path}: calls fetch (use api() in net.js)`] : [];
}

/** Comments that name who asked or when, or tag a review or plan. */
export function commentProblems(path, text) {
	return /\/\/.*\b(Talor|review R\d|sweep \d|until \d{1,2} \w{3} 20\d\d)\b/.test(text) ? [`${path}: comment with history or a person's name`] : [];
}
