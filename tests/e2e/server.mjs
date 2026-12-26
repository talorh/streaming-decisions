// The browser suite's site: the real request path, pages and scripts, with an in-memory database and stand-ins for
// Cloudflare's services. A browser won't keep the pass over http, so the server adds one to each request.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { handleRequest } from "../../src/app/handle-request.ts";
import { buildRouter } from "../../src/app/routes.ts";
import { PASS_MS, passCookie } from "../../src/auth/pass.ts";
import { createTestDeps } from "../helpers/fakes.ts";

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const file = async (req) => {
	const { pathname } = new URL(req.url);
	return new Response(await readFile(join("public", pathname)), { headers: { "Content-Type": TYPES[extname(pathname)] ?? "application/octet-stream" } });
};

/** `setUp(deps, everything)` fills the database and changes the stand-ins; `pass: false` leaves the visitor at the door. */
export async function start(port, setUp) {
	const all = createTestDeps({ config: { siteHost: "localhost", turnstileSiteKey: "1x00000000000000000000AA" } });
	all.deps.assets = { fetch: file };
	await setUp(all.deps, all);
	const pass = (await passCookie(all.deps.config, all.deps.now(), PASS_MS)).split(";")[0];
	const state = { pass: true };
	const server = createServer(async (req, res) => {
		const chunks = [];
		for await (const c of req) chunks.push(c);
		const headers = new Headers(Object.entries(req.headers).filter(([k]) => !k.startsWith(":")).map(([k, v]) => [k, String(v)]));
		if (state.pass) headers.set("Cookie", [req.headers.cookie, pass].filter(Boolean).join("; "));
		const init = { method: req.method, headers, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) };
		const answer = await handleRequest(new Request(`http://localhost:${port}${req.url}`, init), all.deps, buildRouter());
		const out = Object.fromEntries(answer.headers);
		if (out["set-cookie"]) out["set-cookie"] = out["set-cookie"].replace("; Secure", "");
		res.writeHead(answer.status, out);
		res.end(Buffer.from(await answer.arrayBuffer()));
	});
	await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
	return { server, state, ...all };
}
