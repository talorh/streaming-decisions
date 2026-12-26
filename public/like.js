// A title's page: More like this, which takes longer to work out than the rest of the page, so it comes after it.
import { page } from "./net.js";
import { addArrows } from "./rails.js";

const place = document.getElementById("like");
try {
	const rows = [...(await page(place.dataset.from, { timeoutMs: 60000, tries: 1 })).querySelectorAll(".row")].map((r) => document.importNode(r, true));
	place.replaceWith(...rows);
	for (const row of rows) addArrows(row.querySelector(".rail"));
} catch (err) {
	// Non-fatal: the page has everything else.
	place.remove();
	console.warn("like: didn't load", err);
}
