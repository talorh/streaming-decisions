import { html, type SafeHtml } from "../../../shared/html.ts";
import { pick } from "../../../ui/cards.ts";
import type { Suggestions } from "../ask-service.ts";

export function picksView(s: Suggestions): SafeHtml {
	const missing = s.missing ? html`<p class="sub">That sounds like <strong>${s.missing}</strong>, but we can't find it on your services.${s.picks.length ? " These might do instead." : ""}</p>` : "";
	if (!s.picks.length) return html`${missing}<h2>Nothing quite fits on your services</h2><p class="sub">Try fewer details, or switch on another service.</p><p class="acts"><a class="btn" href="/find">Start again</a><a class="btn quiet" href="/services">My services</a></p>`;
	return html`<h2>${s.byAi ? (s.picks.length === 1 ? "One for tonight" : `${s.picks.length} for tonight`) : "Close matches"}</h2>${missing}${s.byAi ? "" : html`<p class="sub">The AI couldn't help just now, so these are the nearest we could find.</p>`}
<div class="picks">${s.picks.map((p) => pick(p.title, p.why))}</div>${s.byAi ? html`<p class="sub small">Picked by AI. Check a title's age rating before putting it on for children.</p>` : ""}`;
}
