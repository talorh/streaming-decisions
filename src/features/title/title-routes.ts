import { htmlResponse } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { requireTitle } from "../catalogue/title-repository.ts";
import { moreLike } from "./more-like.ts";
import { titlePage } from "./views/title-page.ts";

export function registerTitleRoutes(router: Router): void {
	router.get("/title/:id", async ({ deps, params, services }) => {
		const title = await requireTitle(deps.db, params["id"] ?? "", deps.now());
		return htmlResponse(titlePage(title, services, await moreLike(deps, title, services), deps.now()));
	});
}
