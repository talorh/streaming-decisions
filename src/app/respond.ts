import type { SafeHtml } from "../shared/html.ts";

/** Posters and backdrops: signed links straight to the film API's pictures, which it refuses to a Worker. */
const PICTURES = "https://cdn.movieofthenight.com";

/** Turnstile on the check page only. Set on every response by handle-request.ts. A new outside host is added here and
 * nowhere else. */
export function contentSecurityPolicy(o: { turnstile?: boolean } = {}): string {
	const turnstile = o.turnstile ? " https://challenges.cloudflare.com" : "";
	return [
		"default-src 'self'",
		`script-src 'self'${turnstile}`,
		"style-src 'self'",
		"font-src 'self'",
		`img-src 'self' data: ${PICTURES}`,
		turnstile ? `frame-src${turnstile}` : "frame-src 'none'",
		"connect-src 'self'",
		"manifest-src 'self'",
		"object-src 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
		"base-uri 'none'",
	].join("; ");
}

export const BASE_HEADERS: Record<string, string> = {
	"Content-Security-Policy": "default-src 'none'",
	"Permissions-Policy": "geolocation=(), camera=(), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=()",
	"X-Robots-Tag": "noindex, nofollow",
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "same-origin",
	"Strict-Transport-Security": "max-age=31536000",
	"Cache-Control": "no-store",
};

export function htmlResponse(body: SafeHtml, status = 200): Response {
	return new Response(body.__html, { status, headers: { ...BASE_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
}

function json(body: unknown, status: number): Response {
	return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, "Content-Type": "application/json" } });
}
export const jsonOk = (data: unknown) => json({ ok: true, data }, 200);
export const jsonError = (status: number, code: string, message: string) => json({ ok: false, error: { code, message } }, status);

/** 303 after form posts. */
export function redirect(location: string, cookie?: string): Response {
	return new Response(null, { status: 303, headers: { ...BASE_HEADERS, Location: location, ...(cookie ? { "Set-Cookie": cookie } : {}) } });
}
