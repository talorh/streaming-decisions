// npm run staging: the committed code onto staging (staging-decisions.talor.org): the checks, staging's migrations, then the
// Worker in staging mode with its secrets from the git-ignored .secrets.staging.json. Records what it deployed as the git
// ref refs/decisions/staging, which npm run release checks. `-- --dry-run` does everything but change Cloudflare.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const STAGING_D1 = "4b539d65-989a-49a4-963a-06c3309a8465";
const SECRETS = ".secrets.staging.json";
const dryRun = process.argv.includes("--dry-run");
const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: "aedc13c6c38a9b3b87360001281eadd0" };
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const step = (what, cmd, args) => {
	console.log(`staging: ${what}`);
	const run = spawnSync(cmd, args, { stdio: "inherit", env });
	if (run.status !== 0) { console.error(`staging: ${what} failed`); process.exit(1); }
};

if (git("status", "--porcelain")) { console.error("staging: commit first (staging runs only committed code)"); process.exit(1); }
if (!existsSync(SECRETS)) { console.error(`staging: ${SECRETS} is missing (docs/runbooks/cloudflare-setup.md)`); process.exit(1); }
const commit = git("rev-parse", "HEAD");
step("the checks", "npm", ["run", "check"]);
step("staging's migrations", "npx", ["cf", "d1", "migrations", "apply", STAGING_D1, "--dir", "migrations", ...(dryRun ? ["--dry-run"] : [])]);
step("the code", "npx", ["cf", "deploy", "--mode", "staging", "--secrets-file", SECRETS, "--message", `staging ${commit.slice(0, 7)}`, "--tag", commit.slice(0, 12), ...(dryRun ? ["--dry-run"] : [])]);
if (!dryRun) {
	if (git("rev-parse", "HEAD") === commit) git("update-ref", "refs/decisions/staging", commit);
	console.log(`staging: ${commit.slice(0, 7)} is on https://staging-decisions.talor.org`);
}
