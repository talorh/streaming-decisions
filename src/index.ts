import { loadConfig } from "./app/config.ts";
import { buildDeps } from "./app/deps.ts";
import { handleRequest } from "./app/handle-request.ts";
import { buildRouter } from "./app/routes.ts";
import { runJob } from "./jobs/job-runs.ts";
import { DAILY_CRON, refreshCatalogue } from "./jobs/refresh-catalogue.ts";
import { indexTitles } from "./jobs/index-titles.ts";
import { createFetchBudget } from "./platform/fetch-budget.ts";

/** The film API's requests in one daily run: 30 days of them stay inside its 1,000 a month. */
const FILM_REQUESTS_A_RUN = 24;

export default {
	async fetch(req, env) {
		return handleRequest(req, buildDeps(env, loadConfig(env)), buildRouter());
	},
	async scheduled(controller, env) {
		const deps = buildDeps(env, loadConfig(env), { fetch: createFetchBudget(FILM_REQUESTS_A_RUN).fetch });
		if (controller.cron === DAILY_CRON) await runJob(deps, "refresh-catalogue", refreshCatalogue);
		else await runJob(deps, "index-titles", indexTitles);
	},
} satisfies ExportedHandler<Env>;
