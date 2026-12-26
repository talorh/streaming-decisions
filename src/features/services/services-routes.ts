import { htmlResponse, redirect } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { chosenServices, SERVICES_COOKIE } from "../../shared/services.ts";
import { parseForm } from "../../shared/validation.ts";
import { sportPage } from "../sport/views/sport-page.ts";
import { z } from "zod";
import { servicesPage } from "./views/services-page.ts";

const YEAR_S = 365 * 86_400;
const form = z.object({ on: z.array(z.string().max(40)).max(60) });

export function registerServicesRoutes(router: Router): void {
	router.get("/services", async ({ services, url }) => htmlResponse(servicesPage(services, url.searchParams.get("done") === "saved")));
	router.post("/services", async ({ req }) => {
		const { on } = await parseForm(req, form, ["on"]);
		return redirect("/services?done=saved", `${SERVICES_COOKIE}=${chosenServices(on.join(".")).join(".")}; Path=/; Max-Age=${YEAR_S}; HttpOnly; Secure; SameSite=Lax`);
	});
	router.get("/sport", async ({ services }) => htmlResponse(sportPage(services)));
}
