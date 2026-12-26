import { GENRES } from "../../../shared/genres.ts";
import { html, type SafeHtml } from "../../../shared/html.ts";
import { card } from "../../../ui/cards.ts";
import { layout } from "../../../ui/layout.ts";
import type { Card } from "../../catalogue/catalogue-repository.ts";
import type { Browsing } from "../browse-routes.ts";

export type BrowseTab = "movie" | "series" | "sport";
const TABS: ReadonlyArray<[BrowseTab, string, string]> = [["movie", "Movies", "/browse"], ["series", "TV shows", "/browse?kind=series"], ["sport", "Sport", "/sport"]];
export const browseTabs = (on: BrowseTab): SafeHtml =>
	html`<nav class="seg" aria-label="What to browse">${TABS.map(([id, name, href]) => html`<a href="${href}"${id === on ? html` aria-current="page"` : ""}>${name}</a>`)}</nav>`;

const SORTS = { popular: "Popular", rated: "Top rated", newest: "Newest" } as const;
/** Browse's address with some of it changed; what's usual is left out. */
export function browseLink(b: Browsing, change: Partial<Browsing>): string {
	const to = { ...b, page: 1, ...change };
	const q = new URLSearchParams();
	if (to.kind !== "movie") q.set("kind", to.kind);
	if (to.genre) q.set("genre", to.genre);
	if (to.sort !== "popular") q.set("sort", to.sort);
	if (to.page > 1) q.set("page", String(to.page));
	return q.size ? `/browse?${q}` : "/browse";
}

export function browsePage(b: Browsing, cards: Card[], more: boolean): SafeHtml {
	const chip = (href: string, name: string, on: boolean) => html`<a class="chip" href="${href}"${on ? html` aria-current="true"` : ""}>${name}</a>`;
	return layout({ title: b.kind === "movie" ? "Movies" : "TV shows", tab: "browse", scripts: ["/more.js"] }, html`<h1 class="big">Browse</h1>${browseTabs(b.kind)}
<nav class="chips" aria-label="Genre">${chip(browseLink(b, { genre: null }), "All", b.genre === null)}${Object.entries(GENRES).map(([id, name]) => chip(browseLink(b, { genre: id }), name, b.genre === id))}</nav>
<nav class="sorts" aria-label="Order">${Object.entries(SORTS).map(([id, name]) => html`<a href="${browseLink(b, { sort: id as Browsing["sort"] })}"${id === b.sort ? html` aria-current="true"` : ""}>${name}</a>`)}</nav>
${cards.length ? html`<div class="grid" id="grid">${cards.map((t) => card(t))}</div>` : html`<section class="empty"><h2>Nothing here on your services</h2><p>Try another genre, or switch on another service.</p><p><a class="btn" href="/services">Choose your services</a></p></section>`}
${more ? html`<p class="after"><a class="btn quiet" id="more" href="${browseLink(b, { page: b.page + 1 })}">Show more</a></p>` : ""}`);
}
