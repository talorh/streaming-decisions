// On every page: the phone or computer view, Back, and arrows on a row for a mouse.
import { fromThisSite } from "./net.js";
import { addArrows } from "./rails.js";

const root = document.documentElement;

document.addEventListener("click", (e) => {
	const button = e.target.closest("button[data-view]");
	if (button) {
		const mobile = button.dataset.view === "mobile";
		if (mobile) root.dataset.view = "mobile"; else delete root.dataset.view;
		try { localStorage.setItem("view", mobile ? "mobile" : "desktop"); } catch (err) { console.warn("view: couldn't keep the choice", err); }
	}
	// Back goes to the page before when that was one of this site's; a title opened from a shared link goes to Home.
	if (e.target.closest("[data-back]") && fromThisSite() && history.length > 1) { e.preventDefault(); history.back(); }
});

// Enter looks for it, as in a search box. Shift and Enter starts a new line.
document.querySelector(".find textarea")?.addEventListener("keydown", (e) => {
	if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); }
});

for (const rail of document.querySelectorAll(".rail")) addArrows(rail);
