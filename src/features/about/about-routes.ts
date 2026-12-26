import { htmlResponse } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { aboutPage } from "./views/about-page.ts";

export function registerAboutRoutes(router: Router): void {
	router.get("/about", async () => htmlResponse(aboutPage()));
}
