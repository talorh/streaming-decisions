// A title wherever it's shown: a poster in a row or a grid, or a wider line with a reason beside it.
import type { Card } from "../features/catalogue/catalogue-repository.ts";
import { html, type SafeHtml } from "../shared/html.ts";
import { serviceName } from "../shared/services.ts";
import { count, runtimeWords } from "../shared/words.ts";

/** The poster, over the name: the name is what's seen until it loads, or if it can't. */
export const poster = (t: { name: string; poster: string | null }): SafeHtml =>
	html`<span class="poster"><b aria-hidden="true">${t.name}</b>${t.poster ? html`<img src="${t.poster}" alt="" loading="lazy" decoding="async" width="360" height="540">` : ""}</span>`;

export const serviceDots = (ids: string[], max = 3): SafeHtml =>
	html`<span class="svcs">${ids.slice(0, max).map((id) => html`<span class="svc s-${id}">${serviceName(id)}</span>`)}${ids.length > max ? html`<span class="svc more">+${ids.length - max}</span>` : ""}</span>`;

export const facts = (t: { year: number | null; kind: string; runtime: number | null; seasons: number | null; rating: number | null }): string =>
	[t.year, t.kind === "movie" ? t.runtime && runtimeWords(t.runtime) : t.seasons && count(t.seasons, "season"), t.rating && `rated ${t.rating}`].filter(Boolean).join(", ");

export function card(t: Card, note?: string): SafeHtml {
	const services = t.services.map(serviceName).join(", ");
	return html`<a class="card" href="/title/${t.id}" aria-label="${t.name}, on ${services}${note ? `, ${note}` : ""}">${poster(t)}<span class="under${note ? " hot" : ""}">${note ?? services}</span></a>`;
}

export const rail = (name: string, cards: Card[], more?: string, note?: (t: Card) => string): SafeHtml =>
	html`<section class="row"><h2>${more ? html`<a href="${more}">${name}</a>` : name}</h2><div class="rail" tabindex="0" role="group" aria-label="${name}">${cards.map((t) => card(t, note?.(t)))}</div></section>`;

/** A title with why it's here, and how well it matches. */
export const pick = (t: Card, why: string, fit?: string): SafeHtml =>
	html`<a class="pick" href="/title/${t.id}">${poster(t)}<span class="what">${fit ? html`<span class="fit">${fit}</span>` : ""}<strong>${t.name}</strong><span class="soft">${facts(t)}</span><span class="why">${why}</span>${serviceDots(t.services)}</span></a>`;
