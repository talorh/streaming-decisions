import { html, type SafeHtml } from "../../../shared/html.ts";

export const MAX_QUESTION = 1000;
const HINT = "Describe what you feel like, quote a line, or name a title or an actor. The more you say, the better it gets.";

/** Where a family says what it feels like, on Home and on Find. It grows with what's typed (app.css). */
export const askBox = (q: string, rows: number): SafeHtml => html`<form class="find" action="/find" role="search"><textarea id="q" name="q" rows="${rows}" maxlength="${MAX_QUESTION}" placeholder="${HINT}" aria-label="What do you feel like watching?" autocomplete="off" enterkeyhint="search" required minlength="2">${q}</textarea><button type="submit">Find something</button></form>`;
