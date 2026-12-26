import { html, type SafeHtml } from "../../../shared/html.ts";
import { daysLeft } from "../../../shared/time.ts";
import { clip, count } from "../../../shared/words.ts";
import { facts, rail, serviceDots } from "../../../ui/cards.ts";
import { ICONS } from "../../../ui/icons.ts";
import { layout } from "../../../ui/layout.ts";
import { askBox } from "../../find/views/ask-box.ts";
import type { Card } from "../../catalogue/catalogue-repository.ts";
import type { Home } from "../home-service.ts";

const hero = (t: Card): SafeHtml => html`<section class="hero"><picture><source media="(min-width: 700px)" srcset="${t.wide}"><img src="${t.tall ?? t.wide}" alt="" fetchpriority="high"></picture>
<div class="says"><h1>${t.name}</h1><p class="soft">${facts(t)}</p><p class="line">${clip(t.overview, 150)}</p>${serviceDots(t.services)}
<p class="acts"><a class="btn" href="/title/${t.id}#watch">${ICONS.play}Where to watch</a><a class="btn quiet" href="/title/${t.id}">${ICONS.info}Details</a></p></div></section>`;

export function homePage(home: Home, serviceCount: number, now: Date): SafeHtml {
	const empty = html`<section class="empty"><h1>Nothing to show yet</h1><p>None of the services you have switched on has anything to list.</p><p><a class="btn" href="/services">Choose your services</a></p></section>`;
	return layout({ title: "Decisions", tab: "home", bodyClass: "home" }, html`<div class="top"><a class="mark" href="/">Decisions</a><a class="pill" href="/services">${count(serviceCount, "service")}</a></div>
<div class="ask">${askBox("", 3)}</div>
${home.hero ? hero(home.hero) : ""}${home.rows.length ? home.rows.map((r) => rail(r.name, r.cards, r.more, r.leaving ? (t) => (t.expiresAt ? daysLeft(t.expiresAt, now) : "Leaving soon") : undefined)) : empty}`);
}
