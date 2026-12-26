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

/** POST JSON; the answer's data. The check at the door running out sends the page back through it. */
export async function api(path, json) {
	const res = await send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) }, { timeoutMs: 45000, tries: 1 });
	if (res.status === 401) { location.reload(); throw new SiteError(401, "Checking you're still a person."); }
	const body = await res.json().catch(() => null);
	if (!body?.ok) throw new SiteError(res.status, body?.error?.message ?? "Something went wrong. Try again.");
	return body.data;
}

/** One of the site's own pages, as a document to take a piece from. */
export async function page(path) {
	const res = await send(path, {}, { timeoutMs: 15000, tries: 2 });
	if (!res.ok) throw new SiteError(res.status, "That didn't load. Try again.");
	return new DOMParser().parseFromString(await res.text(), "text/html");
}

/** POST a form, whose answer is a redirect when it worked. */
export async function sendForm(form) {
	const res = await send(form.getAttribute("action"), { method: "POST", body: new URLSearchParams(new FormData(form)) }, { timeoutMs: 15000, tries: 2 });
	if (res.type !== "opaqueredirect") throw new SiteError(res.status, "That didn't save. Try again.");
}
