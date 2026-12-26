import { TURNSTILE_ACTION } from "../../../platform/turnstile.ts";
import { html, type SafeHtml } from "../../../shared/html.ts";
import { head } from "../../../ui/layout.ts";

export const checkPage = (o: { siteKey: string; next: string }): SafeHtml => html`<!DOCTYPE html><html lang="en-AU"><head>${head("Quick check")}<script src="/check.js"></script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script></head><body class="alone"><main><p class="mark">Decisions</p>
<h1>What are we watching?</h1><p>One quick check that you're a person, then you're in.</p>
<form method="post" action="/check" id="check"><input type="hidden" name="next" value="${o.next}">
<div class="cf-turnstile" data-sitekey="${o.siteKey}" data-action="${TURNSTILE_ACTION}" data-theme="dark" data-callback="checkPassed"></div>
<noscript><p>Turn on JavaScript to get past this check.</p></noscript></form></main></body></html>`;
