import { htmlResponse } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { GENRES } from "../../shared/genres.ts";
import { listCards } from "../catalogue/catalogue-repository.ts";
import { z } from "zod";
import { browsePage } from "./views/browse-page.ts";

export const A_PAGE = 48;
/** An address someone has edited or an old link: anything it doesn't know is read as not there, as it only filters. */
const query = z.object({
	kind: z.enum(["movie", "series"]).catch("movie"), genre: z.enum(Object.keys(GENRES) as [string, ...string[]]).nullable().catch(null),
	sort: z.enum(["popular", "rated", "newest"]).catch("popular"), page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type Browsing = z.infer<typeof query>;

export function registerBrowseRoutes(router: Router): void {
	router.get("/browse", async ({ deps, url, services }) => {
		const b = query.parse({ kind: url.searchParams.get("kind"), genre: url.searchParams.get("genre"), sort: url.searchParams.get("sort"), page: url.searchParams.get("page") ?? 1 });
		const cards = await listCards(deps.db, { services, now: deps.now(), kind: b.kind, genres: b.genre ? [b.genre] : [], sort: b.sort, limit: A_PAGE + 1, offset: (b.page - 1) * A_PAGE });
		return htmlResponse(browsePage(b, cards.slice(0, A_PAGE), cards.length > A_PAGE));
	});
}
