import { bindings, defineConfig, triggers } from "cf/config";
// Namespace import is required by the cf config API (cf-worker import attribute).
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

// The ids that belong to Decisions (docs/runbooks/cloudflare-setup.md).
const ACCOUNT_ID = "aedc13c6c38a9b3b87360001281eadd0";
const LIVE = { worker: "streaming-decisions", d1Id: "f0343e03-9dd0-4941-99af-81db42512f4c", d1Name: "decisions", index: "decisions", host: "decisions.talor.org", turnstileSiteKey: "0x4AAAAAAHBwQN3NdWRr6mnj", limits: "41" };
const STAGING = { worker: "staging-streaming-decisions", d1Id: "4b539d65-989a-49a4-963a-06c3309a8465", d1Name: "decisions-staging", index: "decisions-staging", host: "staging-decisions.talor.org", turnstileSiteKey: "0x4AAAAAAHBwQdVjJe8-4LeI", limits: "42" };

// `cf dev` evaluates this with mode "development"; `cf deploy` builds "production"; npm run staging deploys "staging".
export default defineConfig(({ mode }) => {
	const isDev = mode === "development", isStaging = mode === "staging";
	const site = isStaging || isDev ? STAGING : LIVE;
	return {
		accountId: ACCOUNT_ID,
		worker: {
			name: site.worker,
			compatibilityDate: "2026-11-24",
			entrypoint,
			// Only its own address, behind the zone's protections: no workers.dev and no preview URLs.
			domains: [site.host],
			workersDev: false,
			previewUrls: false,
			// Beside the database (Oceania): a page makes several queries.
			placement: { region: "aws:ap-southeast-2" },
			assets: { runWorkerFirst: true, notFoundHandling: "none" },
			// Every 15 minutes the search index catches up. About 3am Melbourne the catalogue is refreshed, on the live site only:
			// the film API's monthly requests are shared (jobs/refresh-catalogue.ts DAILY_CRON must match).
			triggers: isDev ? [] : [triggers.scheduled({ schedule: "*/15 * * * *" }), ...(isStaging ? [] : [triggers.scheduled({ schedule: "30 16 * * *" })])],
			// Query strings carry searches, so they're redacted.
			observability: { enabled: true, redactQueryString: true, issues: { enabled: true }, traces: { enabled: true } },
			env: {
				DB: bindings.d1({ id: site.d1Id, name: site.d1Name }),
				ASSETS: bindings.assets(),
				AI: bindings.ai(),
				TITLES: bindings.vectorize({ name: site.index }),
				ASK_LIMIT: bindings.rateLimit({ namespace: `${site.limits}01`, simple: { limit: 10, period: 60 } }),
				CHECK_LIMIT: bindings.rateLimit({ namespace: `${site.limits}02`, simple: { limit: 20, period: 60 } }),
				PAGE_LIMIT: bindings.rateLimit({ namespace: `${site.limits}03`, simple: { limit: 120, period: 60 } }),
				SITE_HOST: bindings.text(isDev ? "localhost" : site.host),
				STAGING: isStaging && bindings.text("1"),
				// Cloudflare's always-passes test key on this computer.
				TURNSTILE_SITE_KEY: bindings.text(isDev ? "1x00000000000000000000AA" : site.turnstileSiteKey),
				TURNSTILE_SECRET: bindings.secret(),
				PASS_SECRET: bindings.secret(),
				STREAMING_API_KEY: bindings.secret(),
			},
		},
	};
});
