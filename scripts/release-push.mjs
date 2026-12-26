// Pushes `commit` to main in the Artifacts repo talor-random/decisions with a write token that lasts 10 minutes and is
// revoked straight after. The token reaches git only as a header in the environment, never on a command line or on disk.
import { execFileSync } from "node:child_process";

const NAMESPACE = "talor-random", REPO = "decisions";
const REMOTE = "https://aedc13c6c38a9b3b87360001281eadd0.artifacts.cloudflare.net/git/talor-random/decisions.git";

export async function pushMain(commit, env) {
	const out = execFileSync("npx", ["cf", "artifacts", "namespaces", "tokens", "create", NAMESPACE, "--repo", REPO, "--scope", "write", "--ttl", "600"], { env, encoding: "utf8" });
	const token = JSON.parse(out.slice(out.indexOf("{")));
	try {
		execFileSync("git", ["push", REMOTE, `${commit}:refs/heads/main`, "staging"], {
			stdio: ["ignore", "inherit", "inherit"],
			env: { ...env, GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "http.extraHeader", GIT_CONFIG_VALUE_0: `Authorization: Bearer ${token.plaintext}` },
		});
		console.log(`release: pushed ${commit.slice(0, 7)} to ${NAMESPACE}/${REPO} main`);
	} finally {
		try {
			execFileSync("npx", ["cf", "artifacts", "namespaces", "tokens", "revoke", token.id, "--namespace", NAMESPACE, "--force"], { env, stdio: "ignore" });
		} catch (err) {
			console.warn(`release: couldn't revoke the push token (it ends in 10 minutes anyway): ${err.message}`);
		}
	}
}
