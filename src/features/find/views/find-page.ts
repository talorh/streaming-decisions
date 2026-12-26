import { html, type SafeHtml } from "../../../shared/html.ts";
import { count } from "../../../shared/words.ts";
import type { Card } from "../../catalogue/catalogue-repository.ts";
import { card } from "../../../ui/cards.ts";
import { layout } from "../../../ui/layout.ts";
import type { Matches } from "../find-service.ts";
import { askBox } from "./ask-box.ts";

const TRIES = [
	"Pro golfer eats pieces of shit for breakfast", "Reader needs t-t-today junior", "Water distribution engineer dominates college football",
	"Dad's new remote skips the boring bits of his life", "She forgets him every night, so he wins her over again every morning",
];
const link = (q: string, ask = false) => `/find?${new URLSearchParams({ q, ...(ask ? { ask: "1" } : {}) })}`;

const grid = (titles: Card[]): SafeHtml => html`<div class="grid">${titles.map((t) => card(t))}</div>`;
const found = (q: string, m: Matches): SafeHtml => html`<h2>${m.person ? `${m.person} on your services` : m.titles.length ? `${count(m.titles.length, "title")} for “${q}”` : `Nothing called “${q}” on your services`}</h2>
${m.titles.length ? grid(m.titles) : m.person ? html`<p class="sub">Nothing with ${m.person} is on the services you have switched on.</p>` : ""}
${m.off.length ? html`<h2>On services you have switched off</h2>${grid(m.off)}` : ""}
<p class="after"><a class="btn quiet" href="${link(q, true)}">Get suggestions for “${q}”</a></p>`;

/** `matches`: null when it's a description, which find.js asks the AI about once the page is there. */
export function findPage(q: string, matches: Matches | null, services: string[]): SafeHtml {
	const asking = q.length >= 2 && !matches;
	return layout({ title: "Find", tab: "find", scripts: ["/find.js"] }, html`<h1 class="big">What do you feel like?</h1>
${askBox(q, 5)}
<div id="out" class="out" aria-live="polite"${asking ? html` data-ask="${q}" data-services="${services.join(".")}"` : ""}>${matches ? found(q, matches) : asking ? html`<p class="wait" id="wait">Working out what you mean</p><noscript><p class="sub">Suggestions need JavaScript. Searching for a title or an actor works without it.</p></noscript>`
	: html`<h2>Try one of these</h2><ul class="tries">${TRIES.map((t) => html`<li><a href="${link(t)}">${t}</a></li>`)}</ul>`}</div>`);
}
