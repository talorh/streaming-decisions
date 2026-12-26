// The cf CLI's answer to one command, as JSON, for the scripts that measure the AI.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile), env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: "aedc13c6c38a9b3b87360001281eadd0" };

export async function cf(args, timeout = 60_000) {
	try {
		const { stdout } = await run("node_modules/.bin/cf", args, { env, timeout, maxBuffer: 1 << 28 });
		const out = JSON.parse(stdout.slice(stdout.search(/[[{]/)));
		return out.result ?? out;
	} catch (err) {
		throw new Error(`cf ${args.slice(0, 3).join(" ")}: ${String(err.stderr || err.message).trim().slice(-300)}`, { cause: err });
	}
}
