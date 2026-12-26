import { genreName } from "../../../shared/genres.ts";
import { html, type SafeHtml } from "../../../shared/html.ts";
import { serviceName } from "../../../shared/services.ts";
import { DAY_MS, daysLeft } from "../../../shared/time.ts";
import { facts, poster, rail } from "../../../ui/cards.ts";
import { ICONS } from "../../../ui/icons.ts";
import { layout } from "../../../ui/layout.ts";
import type { LikeCards } from "../like-lists.ts";
import type { Offered, Title } from "../../catalogue/title-repository.ts";

const SOON_MS = 30 * DAY_MS;
const watch = (o: Offered, now: Date, mine: boolean): SafeHtml => html`<a class="go${mine ? "" : " other"} s-${o.service}" href="${o.link}" target="_blank" rel="noopener noreferrer"><span>${mine ? "Watch on " : ""}${serviceName(o.service)}
${o.expiresAt && Date.parse(o.expiresAt) - now.getTime() < SOON_MS ? html`<small>${daysLeft(o.expiresAt, now)}</small>` : ""}</span>${ICONS.open}</a>`;
const trailer = (t: Title): string => `https://www.youtube.com/results?${new URLSearchParams({ search_query: `${t.name} ${t.year ?? ""} official trailer`.replace(/\s+/g, " ") })}`;
const people = (label: string, names: string[]): SafeHtml | "" => (names.length ? html`<h2>${label}</h2><p class="people">${names.map((n) => html`<a class="chip" href="/find?${new URLSearchParams({ q: n })}">${n}</a>`)}</p>` : "");

export function titlePage(t: Title, services: string[], now: Date): SafeHtml {
	const mine = t.offers.filter((o) => services.includes(o.service)), others = t.offers.filter((o) => !services.includes(o.service));
	const picture = t.wide ?? t.tall;
	return layout({ title: t.name, tab: "none", bodyClass: "titled", scripts: ["/like.js"] }, html`<a class="round back" href="/" data-back aria-label="Back">${ICONS.back}</a>
<section class="hero${picture ? "" : " bare"}">${picture ? html`<picture>${t.wide ? html`<source media="(min-width: 700px)" srcset="${t.wide}">` : ""}<img src="${t.tall ?? t.wide}" alt=""></picture>` : ""}
<div class="says"><h1>${t.name}</h1><p class="soft">${facts(t)}</p><p class="soft">${t.genres.map(genreName).join(", ")}</p>
<p class="acts"><a class="btn quiet" href="${trailer(t)}" target="_blank" rel="noopener noreferrer">${ICONS.play}Find the trailer</a></p></div></section>
<div class="about"><div class="side" aria-hidden="true">${poster(t)}</div><div>
<section id="watch"><h2>${mine.length ? "Included with your services" : "Not included with your services"}</h2>${mine.map((o) => watch(o, now, true))}${mine.length ? html`<p class="soft small">Nothing extra to rent, buy or add on.</p>` : ""}
${others.length ? html`<details${mine.length ? "" : html` open`}><summary>${mine.length ? "Also on" : "It's on"} ${others.length === 1 ? "another service" : `${others.length} other services`}</summary>${others.map((o) => watch(o, now, false))}</details>` : ""}
${t.offers.length ? "" : html`<p>It isn't included with any service we list at the moment.</p>`}</section>
${t.overview ? html`<h2>What it's about</h2><p class="tale">${t.overview}</p>` : ""}${people("Cast", t.cast)}${people(t.kind === "movie" ? "Directed by" : "Made by", t.directors)}</div></div>
<div id="like" data-from="/title/${t.id}/like" aria-live="polite"><section class="row"><h2>More like this</h2><p class="sub wait">Finding what its fans love</p></section></div>`);
}

export const likeRows = (rows: LikeCards[]): SafeHtml => html`${rows.map((r) => rail(r.heading ?? "More like this", r.cards))}`;
