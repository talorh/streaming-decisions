import { notFound } from "../../app/errors.ts";
import type { Router } from "../../app/router.ts";
import { type Picture, pictureUrl } from "../catalogue/title-repository.ts";

const PICTURES: readonly string[] = ["poster", "tall", "wide"];
const HEADERS = { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=2592000, immutable" };

export function registerImageRoutes(router: Router): void {
	router.get("/img/:picture/:id", async ({ deps, params }) => {
		const { picture = "", id = "" } = params;
		if (!PICTURES.includes(picture) || !/^\d{1,12}$/.test(id)) throw notFound("Picture");
		const key = `${picture}/${id}.jpg`;
		const kept = await deps.pictures.kept(key);
		if (kept) return new Response(kept, { headers: HEADERS });
		const url = await pictureUrl(deps.db, id, picture as Picture);
		const fetched = url ? await deps.pictures.fetchAndKeep(key, url) : null;
		if (!fetched) throw notFound("Picture");
		return new Response(fetched, { headers: HEADERS });
	});
}
