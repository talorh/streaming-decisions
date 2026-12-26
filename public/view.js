// In <head>, before paint: which layout was last asked for on this computer, and posters that can't load leaving the
// title's name in their place. A classic script, so it runs before any picture fails.
(() => {
	try {
		if (localStorage.getItem("view") === "mobile") document.documentElement.dataset.view = "mobile";
	} catch (err) {
		console.warn("view: couldn't read the choice", err);
	}
	addEventListener("error", (e) => { if (e.target instanceof HTMLImageElement) e.target.remove(); }, true);
})();
