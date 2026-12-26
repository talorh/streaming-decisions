import { raw, type SafeHtml } from "../shared/html.ts";

const icon = (path: string): SafeHtml => raw(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`);
export const ICONS = {
	home: icon('<path d="M3 11l9-7 9 7v9H3zM10 20v-6h4v6"/>'),
	browse: icon('<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'),
	find: icon('<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>'),
	services: icon('<path d="M4 8h10M18 8h2M4 16h2M10 16h10M16 6v4M8 14v4"/>'),
	play: icon('<path d="M7 4l13 8-13 8z"/>'),
	info: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>'),
	back: icon('<path d="M15 5l-7 7 7 7"/>'),
	open: icon('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'),
};
