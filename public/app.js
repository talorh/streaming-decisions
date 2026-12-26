// On every page: the phone or computer view, Back, and arrows on a row for a mouse.
const root = document.documentElement;

document.addEventListener("click", (e) => {
	const button = e.target.closest("button[data-view]");
	if (button) {
		const mobile = button.dataset.view === "mobile";
		if (mobile) root.dataset.view = "mobile"; else delete root.dataset.view;
		try { localStorage.setItem("view", mobile ? "mobile" : "desktop"); } catch (err) { console.warn("view: couldn't keep the choice", err); }
	}
	// Back goes to the page before when that was one of this site's; a title opened from a shared link goes to Home.
	if (e.target.closest("[data-back]") && document.referrer.startsWith(location.origin) && history.length > 1) { e.preventDefault(); history.back(); }
});

// Enter looks for it, as in a search box. Shift and Enter starts a new line.
document.querySelector(".find textarea")?.addEventListener("keydown", (e) => {
	if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); }
});

const ARROW = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
if (matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches) {
	for (const rail of document.querySelectorAll(".rail")) {
		const arrow = (name, way) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = `nudge ${name}`;
			b.setAttribute("aria-label", way < 0 ? "Earlier titles" : "More titles");
			b.innerHTML = ARROW;
			b.addEventListener("click", () => rail.scrollBy({ left: way * rail.clientWidth * 0.85, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
			return b;
		};
		const prev = arrow("prev", -1), next = arrow("next", 1);
		const show = () => {
			prev.hidden = rail.scrollLeft < 8;
			next.hidden = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8;
		};
		rail.before(prev);
		rail.after(next);
		rail.addEventListener("scroll", show, { passive: true });
		new ResizeObserver(show).observe(rail);
	}
}
