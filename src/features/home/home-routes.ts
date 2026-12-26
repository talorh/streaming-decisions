import { htmlResponse } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { homeRows } from "./home-service.ts";
import { homePage } from "./views/home-page.ts";

export function registerHomeRoutes(router: Router): void {
	router.get("/", async ({ deps, services }) => htmlResponse(homePage(await homeRows(deps, services), services.length, deps.now())));
}
