// Cloudflare Turnstile: the front door's check that a person, not a script, is visiting. The page's widget gives a token
// (public/check.js); the Worker asks Cloudflare whether it's good before it gives out a pass. Live and staging each have
// their own widget and secret.

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** The widget's action on the check page (views/check-page.ts): a token made for anything else isn't taken. */
export const TURNSTILE_ACTION = "check";
const TIMEOUT_MS = 10_000;
/** The longest token Cloudflare makes. */
const MAX_TOKEN = 2048;
/** Cloudflare refusing the site's own secret (wrong, revoked, or the widget deleted), not the person's token. */
const KEY_STATUSES = new Set([401, 403, 404]);

/** "failed": not a person; a token that's missing, longer than Cloudflare makes, already used or too old; or a question
 * Cloudflare refused (a 4xx other than 429; `broken` when it's the site's own secret it refused). "unreachable":
 * Cloudflare didn't answer in time, answered with a 5xx or a 429 (it's limiting its own service), sent something that isn't JSON, or said internal-error. Then a short pass and
 * the daily limits are what hold, rather than nobody being able to get in. */
export type TurnstileResult = "ok" | "failed" | "unreachable";
/** `broken`: failed because Cloudflare refused the site's own secret, so nobody new gets in until it's fixed. */
export interface TurnstileCheck { result: TurnstileResult; detail: string; broken?: true }

export interface TurnstilePort {
	/** `hostname`: the address the page was on, which the token must have been made on (any, on localhost). */
	verify(token: string, ip: string, hostname: string): Promise<TurnstileCheck>;
}

interface Answer { success?: boolean; hostname?: string; action?: string; "error-codes"?: string[] }

export function createTurnstile(o: { secret: string; fetch?: typeof fetch }): TurnstilePort {
	const call = o.fetch ?? fetch;
	const unreachable = (detail: string): TurnstileCheck => ({ result: "unreachable", detail });
	const failed = (detail: string): TurnstileCheck => ({ result: "failed", detail });
	const broken = (detail: string): TurnstileCheck => ({ result: "failed", detail, broken: true });
	return {
		async verify(token, ip, hostname) {
			if (!token) return failed("no token");
			if (token.length > MAX_TOKEN) return failed(`a token over ${MAX_TOKEN} characters`);
			let res: Response;
			try {
				res = await call(VERIFY, { method: "POST", body: new URLSearchParams({ secret: o.secret, response: token, remoteip: ip }), signal: AbortSignal.timeout(TIMEOUT_MS) });
			} catch (err) {
				return unreachable(String(err));
			}
			// A 4xx is Cloudflare refusing what was sent, so the token isn't taken; only its own trouble lets the visitor in.
			if (KEY_STATUSES.has(res.status)) return broken(`HTTP ${res.status}`);
			if (res.status >= 400 && res.status < 500 && res.status !== 429) return failed(`HTTP ${res.status}`);
			if (!res.ok) return unreachable(`HTTP ${res.status}`);
			const answer = await res.json().catch(() => null) as Answer | null;
			if (!answer) return unreachable("an answer that wasn't JSON");
			const codes = answer["error-codes"] ?? [];
			if (codes.includes("internal-error")) return unreachable("internal-error");
			if (codes.some((c) => c.endsWith("-input-secret"))) return broken(codes.join(", "));
			if (!answer.success) return failed(codes.join(", ") || "not a person");
			if (answer.action !== TURNSTILE_ACTION) return failed(`made for "${answer.action ?? ""}"`);
			if (hostname !== "localhost" && answer.hostname !== hostname) return failed(`made on ${answer.hostname ?? "another site"}`);
			return { result: "ok", detail: "" };
		},
	};
}
