// Drives the real request path, with or without a pass made the way the check makes one.
import type { AppDeps } from "../../src/app/deps.ts";
import { handleRequest } from "../../src/app/handle-request.ts";
import { buildRouter } from "../../src/app/routes.ts";
import { PASS_MS, passCookie } from "../../src/auth/pass.ts";

export const ORIGIN = "https://decisions.talor.org";
export const cookieOf = (setCookie: string | null): string => setCookie?.split(";")[0] ?? "";

export async function client(deps: AppDeps, o: { pass?: boolean; services?: string } = {}) {
	const cookies = [...(o.pass === false ? [] : [cookieOf(await passCookie(deps.config, deps.now(), PASS_MS))]), ...(o.services === undefined ? [] : [`services=${o.services}`])].join("; ");
	const send = (path: string, init: RequestInit = {}) => {
		const headers = new Headers(init.headers);
		if (cookies) headers.set("Cookie", cookies);
		if (init.method && !headers.has("Origin")) headers.set("Origin", ORIGIN);
		return handleRequest(new Request(`${ORIGIN}${path}`, { ...init, headers, redirect: "manual" }), deps, buildRouter());
	};
	return {
		send, get: (path: string) => send(path), text: async (path: string) => (await send(path)).text(),
		post: (path: string, form: Record<string, string> | URLSearchParams) => send(path, { method: "POST", body: new URLSearchParams(form) }),
		postJson: (path: string, body: unknown) => send(path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
	};
}
