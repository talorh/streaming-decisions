import { html, type SafeHtml } from "../shared/html.ts";
import { head } from "./layout.ts";

const TITLES: Record<number, string> = { 400: "That didn't work", 403: "Not allowed", 404: "Nothing here", 413: "Too long", 429: "Slow down a little" };

/** An error page anyone can see: the words, a reference to quote, and a way home. */
export function errorPage(status: number, message: string, ray: string | null): SafeHtml {
	const title = TITLES[status] ?? (status >= 500 ? "Something broke" : "That didn't work");
	return html`<!DOCTYPE html><html lang="en-AU"><head>${head(title)}</head><body class="alone"><main><a class="mark" href="/">Decisions</a>
<h1>${title}</h1><p>${message}</p>${ray ? html`<p class="soft">Reference: ${ray}</p>` : ""}<p><a class="btn" href="/">Go to Home</a></p></main></body></html>`;
}
