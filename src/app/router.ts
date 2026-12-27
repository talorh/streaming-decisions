import type { AppDeps } from "./deps.ts";

export interface RequestCtx {
	req: Request;
	url: URL;
	params: Record<string, string>;
	deps: AppDeps;
	/** The visitor's pass, by its random id. */
	passId: string;
	/** Their connection, for the day's limits (auth/home-key.ts). */
	home: string;
	/** The services they have switched on. */
	services: string[];
}
export type Handler = (ctx: RequestCtx) => Promise<Response>;

interface Route { method: string; parts: string[]; handler: Handler }
export interface RouteMatch { handler: Handler; params: Record<string, string> }

const split = (path: string) => path.split("/").filter(Boolean);

// A badly encoded segment can't be a real id: "no such page" rather than a 500.
function decode(segment: string): string | null {
	try {
		return decodeURIComponent(segment);
	} catch (err) {
		if (err instanceof URIError) return null;
		throw err;
	}
}

function matchParts(pattern: string[], segments: string[]): Record<string, string> | null {
	if (pattern.length !== segments.length) return null;
	const params: Record<string, string> = {};
	for (const [i, part] of pattern.entries()) {
		const segment = segments[i] ?? "";
		if (part.startsWith(":")) {
			const value = decode(segment);
			if (value === null) return null;
			params[part.slice(1)] = value;
		} else if (part !== segment) return null;
	}
	return params;
}

export class Router {
	private readonly routes: Route[] = [];

	get(path: string, handler: Handler): void { this.routes.push({ method: "GET", parts: split(path), handler }); }
	post(path: string, handler: Handler): void { this.routes.push({ method: "POST", parts: split(path), handler }); }

	/** Every route, for the front-door suite (tests/app/front-door.test.ts), which must cover each one. */
	list(): Array<{ method: string; path: string }> {
		return this.routes.map((r) => ({ method: r.method, path: `/${r.parts.join("/")}` }));
	}

	match(method: string, pathname: string): RouteMatch | null {
		const wanted = method === "HEAD" ? "GET" : method;
		const segments = split(pathname);
		for (const route of this.routes) {
			if (route.method !== wanted) continue;
			const params = matchParts(route.parts, segments);
			if (params) return { handler: route.handler, params };
		}
		return null;
	}
}
