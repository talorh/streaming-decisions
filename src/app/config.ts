const REQUIRED = {
	turnstileSiteKey: "TURNSTILE_SITE_KEY",
	turnstileSecret: "TURNSTILE_SECRET",
	/** Signs the pass a visitor gets for passing Turnstile (auth/pass.ts). */
	passSecret: "PASS_SECRET",
	filmKey: "STREAMING_API_KEY",
	/** The one hostname the Worker answers on; anything else gets a bare 404. */
	siteHost: "SITE_HOST",
} as const;

export type AppConfig = { readonly [K in keyof typeof REQUIRED]: string } & { readonly staging: boolean };

export class ConfigError extends Error {
	override name = "ConfigError";
}

/** Reads Worker env into typed config. Throws if anything required is missing, so a half-provisioned Worker can't start. */
export function loadConfig(env: object): AppConfig {
	const source = env as Record<string, unknown>;
	const values: Record<string, string> = {};
	const missing: string[] = [];
	for (const [key, name] of Object.entries(REQUIRED)) {
		const value = source[name];
		if (typeof value === "string" && value.trim() !== "") values[key] = value;
		else missing.push(name);
	}
	if (missing.length > 0) throw new ConfigError(`Missing configuration: ${missing.join(", ")}`);
	return { ...(values as Record<keyof typeof REQUIRED, string>), staging: source["STAGING"] === "1" };
}
