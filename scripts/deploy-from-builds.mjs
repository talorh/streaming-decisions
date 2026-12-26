// Workers Builds' deploy command (npm run deploy:builds), after its npm ci && npm run check: the Worker with CHANGELOG.md's
// newest line as the version's message and the commit as its tag, so the dashboard says what changed.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { newestChange } from "./changelog.mjs";

const line = newestChange(readFileSync("CHANGELOG.md", "utf8")) ?? "release";
const commit = (process.env.WORKERS_CI_COMMIT_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" })).trim();
execFileSync("npx", ["cf", "deploy", "--message", line.slice(0, 100), "--tag", commit.slice(0, 12)], { stdio: "inherit" });
