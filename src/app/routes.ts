import { registerAboutRoutes } from "../features/about/about-routes.ts";
import { registerBrowseRoutes } from "../features/browse/browse-routes.ts";
import { registerFindRoutes } from "../features/find/find-routes.ts";
import { registerHomeRoutes } from "../features/home/home-routes.ts";
import { registerImageRoutes } from "../features/images/image-routes.ts";
import { registerServicesRoutes } from "../features/services/services-routes.ts";
import { registerTitleRoutes } from "../features/title/title-routes.ts";
import { Router } from "./router.ts";

export function buildRouter(): Router {
	const router = new Router();
	registerHomeRoutes(router);
	registerBrowseRoutes(router);
	registerFindRoutes(router);
	registerTitleRoutes(router);
	registerServicesRoutes(router);
	registerImageRoutes(router);
	registerAboutRoutes(router);
	return router;
}
