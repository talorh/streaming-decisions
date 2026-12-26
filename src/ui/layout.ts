// Every page's frame. The HTML is the same on a phone and a computer: app.css lays it out as a phone's (tabs along the
// bottom), and desktop.css turns the same pieces into a sidebar on a wide screen with a mouse.
import { html, type SafeHtml } from "../shared/html.ts";
import { ICONS } from "./icons.ts";

export type Tab = "home" | "browse" | "find" | "services" | "none";
export interface LayoutOptions { title: string; tab?: Tab; scripts?: string[]; bodyClass?: string }

export function head(title: string): SafeHtml {
	return html`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title === "Decisions" ? title : `${title} | Decisions`}</title>
<meta name="theme-color" content="#141414"><meta name="robots" content="noindex, nofollow"><meta name="description" content="What to watch tonight, on the services you have.">
<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/figtree.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/cards.css"><link rel="stylesheet" href="/services.css"><link rel="stylesheet" href="/desktop.css">
<script src="/view.js"></script>`;
}

const TABS: ReadonlyArray<{ tab: Tab; href: string; icon: SafeHtml; name: string }> = [
	{ tab: "home", href: "/", icon: ICONS.home, name: "Home" }, { tab: "browse", href: "/browse", icon: ICONS.browse, name: "Browse" },
	{ tab: "find", href: "/find", icon: ICONS.find, name: "Find" }, { tab: "services", href: "/services", icon: ICONS.services, name: "Services" },
];

export function layout(o: LayoutOptions, body: SafeHtml): SafeHtml {
	return html`<!DOCTYPE html><html lang="en-AU"><head>${head(o.title)}</head>
<body class="desk ${o.bodyClass ?? ""}"><a class="skip" href="#main">Skip to the page</a>
<header class="bar"><a class="mark" href="/">Decisions</a>
<nav class="tabs" aria-label="Main">${TABS.map((t) => html`<a href="${t.href}"${o.tab === t.tab ? html` aria-current="page"` : ""}>${t.icon}<span>${t.name}</span></a>`)}</nav>
<div class="barfoot"><button type="button" data-view="mobile">Use the phone view</button><a href="/about">About</a></div></header>
<main id="main">${body}</main>
<footer class="foot"><button type="button" data-view="desktop">Use the computer view</button><p>Streaming information and images are provided by <a href="https://www.movieofthenight.com/about/api" rel="noopener">Streaming Availability API by Movie of the Night</a>.</p><a href="/about">About Decisions</a></footer>
${["/app.js", ...(o.scripts ?? [])].map((s) => html`<script type="module" src="${s}"></script>`)}
</body></html>`;
}
