import { html, type SafeHtml } from "../../../shared/html.ts";
import { count } from "../../../shared/words.ts";
import { card } from "../../../ui/cards.ts";
import { layout } from "../../../ui/layout.ts";
import type { Matches } from "../find-service.ts";

const TRIES = [
	"Pro golfer eats pieces of shit for breakfast", "Reader needs t-t-today junior", "Water distribution engineer dominates college football",
	"Dad's new remote skips the boring bits of his life", "Bloke has to win over the same woman every single day",
];
const link = (q: string, ask = false) => `/find?${new URLSearchParams({ q, ...(ask ? { ask: "1" } : {}) })}`;

const found = (q: string, m: Matches): SafeHtml => html`<h2>${m.person ? `${m.person} on your services` : `${count(m.titles.length, "title")} for “${q}”`}</h2>
${m.titles.length ? html`<div class="grid">${m.titles.map((t) => card(t))}</div>` : html`<p class="sub">Nothing with ${m.person ?? q} is on the services you have switched on.</p>`}
<p class="after"><a class="btn quiet" href="${link(q, true)}">Get suggestions for “${q}”</a></p>`;

/** `matches`: null when it's a description, which find.js asks the AI about once the page is there. */
export function findPage(q: string, matches: Matches | null): SafeHtml {
	const asking = q.length >= 2 && !matches;
	return layout({ title: "Find", tab: "find", scripts: ["/find.js"] }, html`<h1 class="big">Find something</h1>
<form class="find" action="/find" id="find" role="search"><input id="q" name="q" type="search" value="${q}" maxlength="300" placeholder="A title, an actor or a description" aria-label="A title, an actor or a description" autocomplete="off" enterkeyhint="search" required minlength="2"><button type="submit">Find</button></form>
<div id="out" class="out" aria-live="polite"${asking ? html` data-ask="${q}"` : ""}>${matches ? found(q, matches) : asking ? html`<p class="wait" id="wait">Looking through your services</p><noscript><p class="sub">Suggestions need JavaScript. Searching for a title or an actor works without it.</p></noscript>`
	: html`<h2>Try describing it</h2><ul class="tries">${TRIES.map((t) => html`<li><a href="${link(t)}">${t}</a></li>`)}</ul>`}</div>`);
}
