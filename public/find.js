// Find, when what was typed is a description: asks for suggestions and puts them in the page.
import { api, fromThisSite } from "./net.js";
import { addArrows } from "./rails.js";

const out = document.getElementById("out"), box = document.getElementById("q");
const question = out.dataset.ask;
/** The last answer in this tab, so going back to it from a title doesn't ask, and wait, again. */
const KEPT = "suggestions";
const MEANWHILE = [[5000, "Looking through your services"], [10_000, "Choosing the best ones"], [18_000, "Nearly there"]];

function kept() {
	if (performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return null;
	try {
		const last = JSON.parse(sessionStorage.getItem(KEPT));
		return last?.question === question && last.services === out.dataset.services ? last.html : null;
	} catch (err) {
		console.warn("find: couldn't read the last answer", err);
		return null;
	}
}

/** The site's own markup (views/picks-view.ts), with every value in it escaped there. */
function show(html) {
	out.innerHTML = html;
	for (const rail of out.querySelectorAll(".rail")) addArrows(rail);
}

async function ask() {
	const wait = document.getElementById("wait");
	const saying = MEANWHILE.map(([ms, words]) => setTimeout(() => { wait.textContent = words; }, ms));
	try {
		const { html } = await api("/api/suggest", { q: question });
		show(html);
		try { sessionStorage.setItem(KEPT, JSON.stringify({ question, services: out.dataset.services, html })); } catch (err) { console.warn("find: couldn't keep the answer", err); }
	} catch (err) {
		const said = document.createElement("p"), again = document.createElement("p"), link = document.createElement("a");
		said.className = "sub";
		said.textContent = err.message;
		again.className = "after";
		link.className = "btn quiet";
		link.href = location.href;
		link.textContent = "Try again";
		again.append(link);
		wait.replaceWith(said, again);
	} finally {
		saying.forEach(clearTimeout);
	}
}

/** Opened from a link somewhere else: asking uses up one of the day's suggestions, so the visitor says when. */
function offer() {
	const wait = document.getElementById("wait"), button = document.createElement("button");
	button.className = "btn";
	button.type = "button";
	button.textContent = "Get suggestions";
	button.addEventListener("click", () => { button.replaceWith(wait); ask(); });
	wait.replaceWith(button);
}

if (question) {
	const last = kept();
	if (last) show(last);
	else if (fromThisSite()) await ask();
	else offer();
} else if (!box.value && matchMedia("(hover: hover) and (pointer: fine)").matches) box.focus();
