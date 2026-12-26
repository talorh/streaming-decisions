// Find, when what was typed is a description: asks for suggestions and puts them in the page.
import { api } from "./net.js";

const out = document.getElementById("out"), box = document.getElementById("q");
const question = out.dataset.ask;

if (question) {
	try {
		const { html } = await api("/api/suggest", { q: question });
		// The site's own markup (views/picks-view.ts), with every value in it escaped there.
		out.innerHTML = html;
	} catch (err) {
		const said = document.createElement("p"), again = document.createElement("p"), link = document.createElement("a");
		said.className = "sub";
		said.textContent = err.message;
		again.className = "after";
		link.className = "btn quiet";
		link.href = location.href;
		link.textContent = "Try again";
		again.append(link);
		const wait = document.getElementById("wait");
		wait.replaceWith(said, again);
	}
} else if (!box.value && matchMedia("(hover: hover) and (pointer: fine)").matches) box.focus();
