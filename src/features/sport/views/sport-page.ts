import { html, type SafeHtml } from "../../../shared/html.ts";
import { serviceName } from "../../../shared/services.ts";
import { layout } from "../../../ui/layout.ts";
import { browseTabs } from "../../browse/views/browse-page.ts";
import { CHECKED, type Sport, SPORTS } from "../sport-data.ts";

export function sportPage(services: string[]): SafeHtml {
	const has = (s: Sport) => s.shown.some((x) => services.includes(x.service));
	const sports = [...SPORTS.filter(has), ...SPORTS.filter((s) => !has(s))];
	return layout({ title: "Sport", tab: "browse" }, html`<h1 class="big">Browse</h1>${browseTabs("sport")}
<p class="sub">Who shows what. Services you don't have switched on are dimmed. Checked ${CHECKED}; rights change, so look before you sign up for one.</p>
<ul class="sports">${sports.map((s) => html`<li><h2>${s.name}</h2><ul>${s.shown.map((x) => html`<li class="s-${x.service}${services.includes(x.service) ? "" : " off"}"><i class="tag"></i><span><b>${serviceName(x.service)}</b>${x.what}</span></li>`)}</ul></li>`)}</ul>`);
}
