// npm run release: the only way the live site changes (docs/development-standards.md §11). It stops at the first check
// that fails: committed on main; staging ran this commit; npm run check; the browser suite; every migration applied
// live; a new CHANGELOG.md line; cf deploy --dry-run. Then it pushes main to the Artifacts repo, where Workers Builds
// deploys it. `-- --bootstrap` is for releases before Builds is connected: it deploys with cf.
// `-- --check-only` runs every check and stops.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pushMain } from "./release-push.mjs";
import { newestChange } from "./changelog.mjs";

const LIVE_D1 = "f0343e03-9dd0-4941-99af-81db42512f4c";
const args = new Set(process.argv.slice(2));
const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: "aedc13c6c38a9b3b87360001281eadd0" };
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const stop = (why) => { console.error(`release: ${why}`); process.exit(1); };
const step = (what, cmd, a) => {
	console.log(`release: ${what}`);
	if (spawnSync(cmd, a, { stdio: "inherit", env }).status !== 0) stop(`${what} failed`);
};

if (git("branch", "--show-current") !== "main") stop("release only from main (git checkout main && git merge --ff-only staging)");
if (git("status", "--porcelain")) stop("commit first");
const commit = git("rev-parse", "HEAD");
let staged = "";
try { staged = git("rev-parse", "refs/decisions/staging"); } catch { staged = ""; }
const onlyDocs = staged && git("diff", "--name-only", staged, commit).split("\n").filter(Boolean).every((f) => /^(docs\/|tests\/|todo\.md|README\.md|AGENTS\.md|CLAUDE\.md|CHANGELOG\.md)/.test(f));
if (staged !== commit && !onlyDocs) stop("staging hasn't run this commit: npm run staging, test it, then release");
step("the checks", "npm", ["run", "check"]);
step("the browser suite", "npm", ["run", "e2e"]);
const pending = execFileSync("npx", ["cf", "d1", "migrations", "list", LIVE_D1, "--dir", "migrations"], { env, encoding: "utf8" });
if (/"status":\s*"(pending|❌)"|Pending/i.test(pending)) stop(`migrations aren't all applied live: npx cf d1 migrations apply ${LIVE_D1} --dir migrations`);
const line = newestChange(readFileSync("CHANGELOG.md", "utf8"));
if (!line) stop("CHANGELOG.md has no line for this release (- [Feature|Enhancement|Fix] **Area:** what changed)");
// What the last release put live, kept as a git ref; this computer's first release has none to compare.
let live = "";
try { live = git("show", "refs/decisions/live:CHANGELOG.md"); } catch { live = ""; }
if (line === newestChange(live)) stop("CHANGELOG.md's newest line is already live: add this release's");
step("the dry run", "npx", ["cf", "deploy", "--dry-run"]);
if (args.has("--check-only")) { console.log("release: every check passed (--check-only: nothing pushed)"); process.exit(0); }
if (git("rev-parse", "HEAD") !== commit) stop("HEAD moved while the checks ran: run release again");
await pushMain(commit, env);
if (args.has("--bootstrap")) step("the deploy (before Workers Builds is connected)", "npx", ["cf", "deploy", "--secrets-file", ".secrets.production.json", "--message", line.slice(0, 100), "--tag", commit.slice(0, 12)]);
else console.log("release: pushed; Workers Builds deploys it (cf builds list to follow)");
git("update-ref", "refs/decisions/live", commit);
