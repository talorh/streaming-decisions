import { loadConfig } from "./app/config.ts";
import { buildDeps } from "./app/deps.ts";
import { handleRequest } from "./app/handle-request.ts";
import { buildRouter } from "./app/routes.ts";
import { runJob } from "./jobs/job-runs.ts";
import { fillCatalogue, MOST_A_NIGHT } from "./jobs/fill-catalogue.ts";
import { DAILY_CRON, REFRESH_REQUESTS, refreshCatalogue } from "./jobs/refresh-catalogue.ts";
import { indexTitles } from "./jobs/index-titles.ts";
import { createFetchBudget } from "./platform/fetch-budget.ts";

export default {
	async fetch(req, env) {
		return handleRequest(req, buildDeps(env, loadConfig(env)), buildRouter());
	},
	async scheduled(controller, env) {
		const deps = buildDeps(env, loadConfig(env), { fetch: createFetchBudget(REFRESH_REQUESTS + MOST_A_NIGHT).fetch });
		if (controller.cron !== DAILY_CRON) return runJob(deps, "index-titles", indexTitles);
		try {
			await runJob(deps, "refresh-catalogue", refreshCatalogue);
		} finally {
			await runJob(deps, "fill-catalogue", fillCatalogue);
		}
	},
} satisfies ExportedHandler<Env>;
