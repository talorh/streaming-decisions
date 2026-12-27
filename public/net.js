// Every page script's call to the site. Network trouble is retried once; the site's own refusals never are.
export class SiteError extends Error {
	constructor(status, message) { super(message); this.status = status; }
}

async function send(path, init, { timeoutMs, tries }) {
	for (let attempt = 1; ; attempt++) {
		try {
			return await fetch(path, { ...init, redirect: "manual", credentials: "same-origin", signal: AbortSignal.timeout(timeoutMs) });
		} catch (err) {
			if (attempt >= tries) throw new SiteError(0, "We couldn't reach the site. Check your connection and try again.");
			console.warn("net: trying again", err);
			await new Promise((r) => setTimeout(r, 600));
		}
	}
}

/** The pass has run out: the page goes back through the check at the door. */
function checkAgain() {
	location.reload();
	throw new SiteError(401, "Checking you're still a person.");
}

/** POST JSON; the answer's data. */
export async function api(path, json) {
	const res = await send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) }, { timeoutMs: 80000, tries: 1 });
	if (res.status === 401) checkAgain();
	const body = await res.json().catch(() => null);
	if (!body?.ok) throw new SiteError(res.status, body?.error?.message ?? "Something went wrong. Try again.");
	return body.data;
}

/** One of the site's own pages, as a document to take a piece from. */
export async function page(path, how = { timeoutMs: 15000, tries: 2 }) {
	const res = await send(path, {}, how);
	if (res.status === 401) checkAgain();
	if (!res.ok) throw new SiteError(res.status, "That didn't load. Try again.");
	return new DOMParser().parseFromString(await res.text(), "text/html");
}

/** POST a form, whose answer is a redirect when it worked. */
export async function sendForm(form) {
	const res = await send(form.getAttribute("action"), { method: "POST", body: new URLSearchParams(new FormData(form)) }, { timeoutMs: 15000, tries: 2 });
	if (res.status === 401) checkAgain();
	if (res.type !== "opaqueredirect") throw new SiteError(res.status, "That didn't save. Try again.");
}

/** Whether this page was opened from another of the site's own. */
export const fromThisSite = () => URL.canParse(document.referrer) && new URL(document.referrer).origin === location.origin;
