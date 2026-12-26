import { tooMany } from "../../app/errors.ts";
import { htmlResponse, jsonOk } from "../../app/respond.ts";
import type { Router } from "../../app/router.ts";
import { parseJson } from "../../shared/validation.ts";
import { z } from "zod";
import { suggest } from "./ask-service.ts";
import { directMatches } from "./find-service.ts";
import { MAX_QUESTION } from "./views/ask-box.ts";
import { findPage } from "./views/find-page.ts";
import { picksView } from "./views/picks-view.ts";

const question = z.object({ q: z.string().trim().min(2, "Say a little more").max(MAX_QUESTION, `Keep it under ${MAX_QUESTION} characters`) });

export function registerFindRoutes(router: Router): void {
	// A name is answered with the page. A description is answered by the page's script asking for suggestions.
	router.get("/find", async ({ deps, url, services }) => {
		const q = (url.searchParams.get("q") ?? "").trim().slice(0, MAX_QUESTION);
		const asked = url.searchParams.get("ask") === "1";
		return htmlResponse(findPage(q, q.length < 2 || asked ? null : await directMatches(deps, q, services), services));
	});
	router.post("/api/suggest", async ({ req, deps, passId, services }) => {
		if (!(await deps.askLimit.allows(req.headers.get("CF-Connecting-IP") ?? passId))) throw tooMany("That's a lot of questions at once. Wait a minute, then ask again.");
		const { q } = await parseJson(req, question);
		return jsonOk({ html: picksView(await suggest(deps, q, services, passId)).__html });
	});
}
