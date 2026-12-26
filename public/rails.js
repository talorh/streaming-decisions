// Arrows on a row of titles, for a mouse. A finger or a trackpad swipes it.
const ARROW = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const byMouse = matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches;

export function addArrows(rail) {
	if (!byMouse) return;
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
