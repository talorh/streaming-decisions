import { htmlResponse } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { listCards } from "../catalogue/catalogue-repository.ts";
import { requireTitle } from "../catalogue/title-repository.ts";
import { titlePage } from "./views/title-page.ts";

export function registerTitleRoutes(router: Router): void {
	router.get("/title/:id", async ({ deps, params, services }) => {
		const title = await requireTitle(deps.db, params["id"] ?? "", deps.now());
		const like = title.genres.length ? await listCards(deps.db, { services, now: deps.now(), kind: title.kind, genres: title.genres.slice(0, 2), minRating: 60, limit: 17 }) : [];
		return htmlResponse(titlePage(title, services, like.filter((t) => t.id !== title.id).slice(0, 16), deps.now()));
	});
}
