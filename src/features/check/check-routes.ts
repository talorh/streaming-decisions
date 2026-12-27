// The front door: Turnstile once, then a pass (auth/pass.ts) for 30 days.
import type { AppDeps } from "../../app/deps.ts";
import { forbidden, tooMany } from "../../app/errors.ts";
import { htmlResponse, redirect } from "../../app/respond.ts";
import { PASS_MS, passCookie, SHORT_PASS_MS } from "../../auth/pass.ts";
import { parseForm } from "../../shared/validation.ts";
import { z } from "zod";
import { checkPage } from "./views/check-page.ts";

const form = z.object({ "cf-turnstile-response": z.string().max(4096).default(""), next: z.string().max(2048).default("/") });

/** A path on this site to go back to: never another site's address ("//evil", "/\evil", or "/.//evil", whose path is "//evil" once it's read). */
export function safeNext(next: string | null, origin: string): string {
	if (!next?.startsWith("/")) return "/";
	const url = URL.canParse(next, origin) ? new URL(next, origin) : null;
	return url?.origin === origin && !url.pathname.startsWith("//") && url.pathname !== "/check" ? url.pathname + url.search : "/";
}

export async function checkResponse(req: Request, url: URL, deps: AppDeps, hasPass: boolean): Promise<Response> {
	if (req.method !== "POST") {
		const next = safeNext(url.searchParams.get("next"), url.origin);
		return hasPass ? redirect(next) : htmlResponse(checkPage({ siteKey: deps.config.turnstileSiteKey, next }));
	}
	const ip = req.headers.get("CF-Connecting-IP") ?? "";
	if (!(await deps.checkLimit.allows(ip))) throw tooMany("Too many tries from here. Wait a minute, then reload.");
	const sent = await parseForm(req, form);
	const check = await deps.turnstile.verify(sent["cf-turnstile-response"], ip, url.hostname);
	if (check.result !== "ok") console[check.broken ? "error" : "warn"](JSON.stringify({ event: "check_not_passed", result: check.result, detail: check.detail }));
	if (check.result === "failed") throw forbidden("We couldn't check you're a person. Go to Home and try again.");
	// Unreachable is Cloudflare's trouble, not the visitor's: a short pass, and the daily limits still hold.
	return redirect(safeNext(sent.next, url.origin), await passCookie(deps.config, deps.now(), check.result === "ok" ? PASS_MS : SHORT_PASS_MS));
}
