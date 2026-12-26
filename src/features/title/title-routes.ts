import { htmlResponse } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { requireTitle } from "../catalogue/title-repository.ts";
import { likeLists } from "./like-lists.ts";
import { likeRows, titlePage } from "./views/title-page.ts";

export function registerTitleRoutes(router: Router): void {
	router.get("/title/:id", async ({ deps, params, services }) => {
		const title = await requireTitle(deps.db, params["id"] ?? "", deps.now());
		return htmlResponse(titlePage(title, services, deps.now()));
	});
	// The row takes the AI a few seconds the first time, so the page's script asks for it (public/like.js).
	router.get("/title/:id/like", async ({ req, deps, params, services, passId }) =>
		htmlResponse(likeRows(await likeLists(deps, await requireTitle(deps.db, params["id"] ?? "", deps.now()), services, req.headers.get("CF-Connecting-IP") ?? passId))));
}
