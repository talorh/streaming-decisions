import { html, type SafeHtml } from "../../../shared/html.ts";
import { GROUPS, SERVICES } from "../../../shared/services.ts";
import { layout } from "../../../ui/layout.ts";

export const servicesPage = (on: string[], saved: boolean): SafeHtml => layout({ title: "My services", tab: "services", scripts: ["/services.js"] }, html`<h1 class="big">My services</h1>
<p class="sub">Switch on what your family has. Everything on the site then comes from those. It's remembered on this device.</p>
<p class="sub said" id="said" role="status">${saved ? "Saved." : ""}</p>
<form method="post" action="/services" id="services">${GROUPS.map((g) => html`<fieldset><legend>${g.name}</legend><div class="switches">${SERVICES.filter((s) => s.group === g.group).map((s) =>
	html`<label class="switch s-${s.id}"><i class="tag"></i><span>${s.name}</span><input type="checkbox" role="switch" name="on" value="${s.id}"${on.includes(s.id) ? html` checked` : ""}><em aria-hidden="true"></em></label>`)}</div></fieldset>`)}
<p class="after"><button class="btn" type="submit">Save</button></p></form>`);
