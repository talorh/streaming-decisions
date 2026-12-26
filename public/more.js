// Browse's Show more: the next page's posters join these ones. Without it, the link goes to the next page.
import { page } from "./net.js";

const grid = document.getElementById("grid");
let more = document.getElementById("more");

async function add() {
	const link = more;
	link.textContent = "Loading";
	try {
		const next = await page(link.getAttribute("href"));
		const cards = [...next.querySelectorAll("#grid > .card")].map((c) => document.importNode(c, true));
		grid.append(...cards);
		cards[0]?.focus({ preventScroll: true });
		more = next.getElementById("more");
		if (more) link.setAttribute("href", more.getAttribute("href"));
		else link.parentElement.remove();
		more = more && link;
		link.textContent = "Show more";
	} catch (err) {
		console.warn("more: didn't load", err);
		link.textContent = "That didn't load. Try again";
	}
}
more?.addEventListener("click", (e) => {
	if (e.ctrlKey || e.metaKey || e.shiftKey) return;
	e.preventDefault();
	if (more.textContent !== "Loading") add();
});
