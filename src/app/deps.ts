import { createFilmApi, type FilmPort } from "../platform/film-api.ts";
import { createPictures, type PicturesPort } from "../platform/pictures.ts";
import { createTitleIndex, type TitleIndexPort } from "../platform/title-index.ts";
import { createTurnstile, type TurnstilePort } from "../platform/turnstile.ts";
import { type AiPort, createAi } from "../platform/workers-ai.ts";
import type { AppConfig } from "./config.ts";

/** The static files in public/. */
export interface AssetsPort { fetch(req: Request): Promise<Response> }
/** Whether this address (`key`) is still inside its limit. */
export interface LimitPort { allows(key: string): Promise<boolean> }

/** Everything a handler, service or job may use. Built per request or run in src/index.ts; faked in tests. */
export interface AppDeps {
	db: D1Database;
	config: AppConfig;
	ai: AiPort;
	index: TitleIndexPort;
	films: FilmPort;
	pictures: PicturesPort;
	turnstile: TurnstilePort;
	/** Suggestions, 10 a minute an address. */
	askLimit: LimitPort;
	/** Goes at the front door, 20 a minute an address. */
	checkLimit: LimitPort;
	assets: AssetsPort;
	now: () => Date;
}

const limiter = (binding: RateLimit): LimitPort => ({ allows: async (key) => (await binding.limit({ key })).success });

/** `fetch`: what the platform clients call out with (the cron passes a budgeted one). */
export function buildDeps(env: Env, config: AppConfig, o: { fetch?: typeof globalThis.fetch } = {}): AppDeps {
	const { fetch } = o;
	const outside = fetch ? { fetch } : {};
	return {
		db: env.DB,
		config,
		ai: createAi(env.AI),
		index: createTitleIndex(env.TITLES),
		films: createFilmApi({ key: config.filmKey, ...outside }),
		pictures: createPictures({ bucket: env.POSTERS, ...outside }),
		turnstile: createTurnstile({ secret: config.turnstileSecret, ...outside }),
		askLimit: limiter(env.ASK_LIMIT),
		checkLimit: limiter(env.CHECK_LIMIT),
		assets: { fetch: (req) => env.ASSETS.fetch(req) },
		now: () => new Date(),
	};
}
