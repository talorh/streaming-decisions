// Shows as the film API sends them, and a small catalogue made of them.
import type { AppDeps } from "../../src/app/deps.ts";
import { saveTitles } from "../../src/features/catalogue/catalogue-repository.ts";
import { toTitle } from "../../src/features/catalogue/from-api.ts";

export const option = (service: string, type = "subscription", more: Record<string, unknown> = {}) => ({ service: { id: service }, type, link: `https://example.com/${service}`, ...more });
const pictures = (kind: string) => ({ w360: `https://cdn.movieofthenight.com/${kind}/360.jpg`, w720: `https://cdn.movieofthenight.com/${kind}/720.jpg`, w1080: `https://cdn.movieofthenight.com/${kind}/1080.jpg` });
export const show = (id: string, title: string, more: Record<string, unknown> = {}) => ({
	id, showType: "movie", title, overview: `${title} overview.`, releaseYear: 2010, runtime: 100, rating: 80, genres: [{ id: "comedy", name: "Comedy" }], cast: ["Sam Neill"], directors: ["Jo Director"],
	imageSet: { verticalPoster: pictures("poster"), verticalBackdrop: pictures("tall"), horizontalBackdrop: pictures("wide") }, streamingOptions: { au: [option("netflix")] }, ...more,
});
export async function keep(deps: AppDeps, shows: Array<ReturnType<typeof show>>): Promise<void> {
	await saveTitles(deps.db, shows.map((s, i) => { const t = toTitle(s, i + 1); if (!t) throw new Error(`${s.title} couldn't be read`); return t; }), deps.now());
}
export const genres = (...ids: string[]) => ids.map((id) => ({ id, name: id }));
