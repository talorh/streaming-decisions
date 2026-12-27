// npm run release's last steps: push the commit to main on GitHub, where Workers Builds runs `npm ci && npm run check` and
// then `npm run deploy:builds` (scripts/deploy-from-builds.mjs), and follow that build to its end.
import { execFileSync } from "node:child_process";
import { scanRange } from "./secret-git.mjs";

/** The Worker's tag, which its builds are filed under. */
export const WORKER_TAG = "81c7ae8cd2fb49de92b8a324fc4f265a";
const WAIT_MS = 15 * 60_000, LOOK_EVERY_MS = 10_000;

/** Never forced: a push GitHub refuses means main has something this computer doesn't. What it sends is scanned for keys first, whether or not the git hooks are there. */
export function pushMain(commit, env) {
	const { problems } = scanRange([commit, "refs/heads/staging", "--not", "--remotes=origin"]);
	if (problems.length) throw new Error(`what looks like a key is in the release, so nothing was pushed:\n${problems.join("\n")}`);
	execFileSync("git", ["push", "origin", `${commit}:refs/heads/main`, "refs/heads/staging:refs/heads/staging"], { stdio: ["ignore", "inherit", "inherit"], env: { ...env, GIT_TERMINAL_PROMPT: "0" } });
}

/** How far the newest build of `commit` has got: "waiting", "running", "deployed" or "failed". */
export function buildOf(builds, commit) {
	const [b] = builds.filter((x) => x.build_trigger_metadata?.commit_hash === commit).sort((x, y) => Date.parse(y.created_on) - Date.parse(x.created_on));
	if (!b) return { state: "waiting" };
	if (b.status !== "stopped") return { state: "running", id: b.build_uuid };
	return { state: b.build_outcome === "success" ? "deployed" : "failed", id: b.build_uuid };
}

function builds(env) {
	const out = execFileSync("npx", ["cf", "builds", "list", "--worker", WORKER_TAG, "--per-page", "10"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
	const said = JSON.parse(out.slice(out.search(/^\s*[[{]/m)));
	return Array.isArray(said) ? said : (said.result ?? said.builds ?? []);
}

export async function followBuild(commit, env) {
	const end = Date.now() + WAIT_MS;
	let last = "";
	while (Date.now() < end) {
		try {
			const now = buildOf(builds(env), commit);
			if (now.state !== last) console.log(`release: the build is ${(last = now.state)}${now.id ? ` (${now.id})` : ""}`);
			if (now.state === "deployed" || now.state === "failed") return now;
		} catch (err) {
			// The build goes on whether or not this computer can see it.
			console.warn(`release: couldn't read the builds just now, looking again (${String(err.message).split("\n")[0]})`);
		}
		await new Promise((done) => { setTimeout(done, LOOK_EVERY_MS); });
	}
	return { state: "unfinished" };
}
