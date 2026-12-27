// Every request's path (docs/architecture.md): the host, the same-origin check on writes, files, the check page, the
// pass, then the route.
import { homeKey } from "../auth/home-key.ts";
import { PASS_COOKIE, readPass } from "../auth/pass.ts";
import { checkResponse } from "../features/check/check-routes.ts";
import { readCookie } from "../shared/cookies.ts";
import { chosenServices, SERVICES_COOKIE } from "../shared/services.ts";
import { errorPage } from "../ui/status-pages.ts";
import type { AppDeps } from "./deps.ts";
import { forbidden, HttpError, notFound, tooMany, unauthenticated } from "./errors.ts";
import { contentSecurityPolicy, htmlResponse, jsonError, redirect } from "./respond.ts";
import type { Router } from "./router.ts";
import { isStaticFile } from "./static-files.ts";

export async function handleRequest(req: Request, deps: AppDeps, router: Router): Promise<Response> {
	const url = new URL(req.url);
	// Only the site's own address: anything else is outside the zone's protections.
	if (url.hostname !== deps.config.siteHost) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
	let response: Response;
	try {
		response = await respond(req, url, deps, router);
	} catch (err) {
		response = failed(req, url, err);
	}
	// A static file's response (the ASSETS binding) has headers that can't be changed: a copy can.
	response = new Response(response.body, response);
	response.headers.set("Content-Security-Policy", contentSecurityPolicy({ turnstile: url.pathname === "/check" }));
	response.headers.set("X-Robots-Tag", "noindex, nofollow");
	response.headers.set("X-Content-Type-Options", "nosniff");
	return response;
}

async function respond(req: Request, url: URL, deps: AppDeps, router: Router): Promise<Response> {
	// This blocks cross-site posts riding the pass.
	if (req.method !== "GET" && req.method !== "HEAD" && req.headers.get("Origin") !== url.origin) throw forbidden("Cross-site request blocked.");
	if (isStaticFile(url.pathname)) return deps.assets.fetch(req);
	const passId = await readPass(deps.config, readCookie(req, PASS_COOKIE), deps.now());
	if (url.pathname === "/check") return await checkResponse(req, url, deps, passId !== null);
	if (!passId) throw unauthenticated("Reload the page to carry on.");
	const ip = req.headers.get("CF-Connecting-IP"), home = ip ? await homeKey(deps.config, ip, deps.now()) : passId;
	if (!(await deps.pageLimit.allows(home))) throw tooMany("That's a lot of pages at once. Wait a minute, then try again.");
	const match = router.match(req.method, url.pathname);
	if (!match) throw notFound("Page");
	return await match.handler({ req, url, params: match.params, deps, passId, home, services: chosenServices(readCookie(req, SERVICES_COOKIE)) });
}

/** Without a pass, a page goes to the check and comes back. A script (which would follow it unseen) gets the 401. Anything
 * else gets its error page, or JSON from /api/. */
function failed(req: Request, url: URL, err: unknown): Response {
	const api = url.pathname.startsWith("/api/");
	const known = err instanceof HttpError;
	const byScript = !["navigate", null].includes(req.headers.get("Sec-Fetch-Mode"));
	if (!api && !byScript && known && err.status === 401) return redirect(`/check?next=${encodeURIComponent(req.method === "GET" ? url.pathname + url.search : "/")}`);
	const ray = req.headers.get("cf-ray")?.split("-")[0] || null;
	const status = known ? err.status : 500;
	if (status >= 500) {
		const cause = err instanceof Error && err.cause !== undefined ? String(err.cause) : undefined;
		console.error(JSON.stringify({ event: "request_error", method: req.method, path: url.pathname, ray, status, error: String(err), cause }));
	}
	const message = known ? err.message : "Something went wrong. Try again.";
	return api ? jsonError(status, known ? err.code : "internal", message) : htmlResponse(errorPage(status, message, ray), status);
}
