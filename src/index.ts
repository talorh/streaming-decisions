import { loadConfig } from "./app/config.ts";
import { buildDeps } from "./app/deps.ts";
import { handleRequest } from "./app/handle-request.ts";
import { buildRouter } from "./app/routes.ts";
import { runJob } from "./jobs/job-runs.ts";
import { fillCatalogue, MOST_A_NIGHT } from "./jobs/fill-catalogue.ts";
import { DAILY_CRON, REFRESH_REQUESTS, refreshCatalogue } from "./jobs/refresh-catalogue.ts";
import { indexTitles } from "./jobs/index-titles.ts";
import { judgeTitles } from "./jobs/judge-titles.ts";
import { createFetchBudget } from "./platform/fetch-budget.ts";

export default {
	async fetch(req, env) {
		return handleRequest(req, buildDeps(env, loadConfig(env)), buildRouter());
	},
	async scheduled(controller, env) {
		const deps = buildDeps(env, loadConfig(env), { fetch: createFetchBudget(REFRESH_REQUESTS + MOST_A_NIGHT).fetch });
		const daily = controller.cron === DAILY_CRON;
		// The second runs whether or not the first worked.
		try {
			await (daily ? runJob(deps, "refresh-catalogue", refreshCatalogue) : runJob(deps, "judge-titles", judgeTitles));
		} finally {
			await (daily ? runJob(deps, "fill-catalogue", fillCatalogue) : runJob(deps, "index-titles", indexTitles));
		}
	},
} satisfies ExportedHandler<Env>;
