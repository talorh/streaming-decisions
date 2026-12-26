import { html, type SafeHtml } from "../../../shared/html.ts";
import type { Card } from "../../catalogue/catalogue-repository.ts";
import { serviceName } from "../../../shared/services.ts";
import { pick, rail } from "../../../ui/cards.ts";
import type { Suggestions } from "../ask-service.ts";

/** A pick's score, in words: why it's above or below the next one. */
const fitWords = (fit: number | null): string | undefined => (fit === null ? undefined : fit >= 90 ? "Spot on" : fit >= 70 ? "Strong match" : "Partly matches");

export function picksView(s: Suggestions): SafeHtml {
	const where = (t: Card) => html`<a href="/title/${t.id}">${t.name}</a>${t.year ? ` (${t.year})` : ""}`, on = (t: Card) => t.services.map(serviceName).join(" and ");
	const missing = s.missing ? html`<p class="sub">That sounds like ${s.missing.card ? html`${where(s.missing.card)}, which is on ${on(s.missing.card)}. You have ${s.missing.card.services.length > 1 ? "those" : "that"} switched off.` : html`<strong>${s.missing.name}</strong>, but we can't find it on your services.`}${s.picks.length || s.more.length ? " These might do instead." : ""}</p>` : "";
	if (!s.picks.length && !s.more.length) return html`${missing}<h2>Nothing quite fits on your services</h2><p class="sub">Try fewer details, or switch on another service.</p><p class="acts"><a class="btn" href="/find">Start again</a><a class="btn quiet" href="/services">My services</a></p>`;
	const matches = s.picks.length ? html`<h2>${!s.byAi ? "Close matches" : s.picks.length === 1 ? "Best match" : "Best matches"}</h2>${missing}${s.byAi ? "" : html`<p class="sub">The AI couldn't help just now, so these are the nearest we could find.</p>`}
<div class="picks">${s.picks.map((p) => pick(p.title, p.why, fitWords(p.fit)))}</div>${s.off.map((t) => html`<p class="sub">${where(t)} is on ${on(t)}, which you have switched off.</p>`)}` : html`<h2>Nothing matches all of that</h2>${missing}`;
	return html`${matches}${s.more.length ? html`<div class="also"><h2>You might also like</h2>${s.more.map((g) => rail(g.heading, g.titles))}</div>` : ""}
${s.byAi ? html`<p class="sub small end">Chosen by AI. Check a title's age rating before putting it on for children.</p>` : ""}`;
}
