// The film API's shows and changes as the site keeps them. Pure, so scripts/load-catalogue.mjs uses it too.
import { z } from "zod";
import { isGenre } from "../../shared/genres.ts";
import { isIncluded } from "../../shared/services.ts";
import { searchable } from "../../shared/words.ts";

/** Seconds, up to the year 9999: one past what a date can hold would fail the whole page of listings. */
const when = z.number().min(0).max(253_402_300_799);
/** On one line, as titles are put to the AI in numbered lists. */
const line = z.string().transform((text) => text.replace(/\s+/g, " ").trim());
const images = z.record(z.string(), z.string()).optional();
const option = z.object({ service: z.object({ id: z.string() }), type: z.string(), link: z.url({ protocol: /^https$/ }), expiresOn: when.optional() });
export const showSchema = z.object({
	id: z.string().regex(/^\d+$/), showType: z.enum(["movie", "series"]), title: line.pipe(z.string().min(1).max(300)), overview: line.nullish(),
	releaseYear: z.number().nullish(), firstAirYear: z.number().nullish(), runtime: z.number().nullish(), seasonCount: z.number().nullish(), rating: z.number().nullish(),
	genres: z.array(z.object({ id: z.string() })), cast: z.array(z.string()).nullish(), directors: z.array(z.string()).nullish(), creators: z.array(z.string()).nullish(),
	imageSet: z.object({ verticalPoster: images, verticalBackdrop: images, horizontalBackdrop: images }).nullish(),
	streamingOptions: z.object({ au: z.array(z.unknown()).optional() }).nullish(),
});
export const changeSchema = z.object({ showId: z.string(), service: z.object({ id: z.string() }), streamingOptionType: z.string(), timestamp: when.optional() });

export interface Offer { service: string; link: string; expiresAt: string | null }
export interface Person { name: string; search: string }
export interface NewTitle {
	id: string; kind: "movie" | "series"; name: string; search: string; year: number | null; overview: string; runtime: number | null; seasons: number | null;
	rating: number | null; genres: string[]; cast: string[]; directors: string[]; people: Person[]; poster: string | null; tall: string | null; wide: string | null;
	rank: number | null; offers: Offer[];
}
export interface Arrival { titleId: string; service: string; at: string }

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

/** One offer a service (the film API can list several qualities): the one that lasts longest. */
function offersOf(options: unknown[]): Offer[] {
	const best = new Map<string, Offer>();
	for (const raw of options) {
		const read = option.safeParse(raw);
		if (!read.success || !isIncluded(read.data.service.id, read.data.type)) continue;
		const o: Offer = { service: read.data.service.id, link: read.data.link, expiresAt: read.data.expiresOn ? iso(read.data.expiresOn) : null };
		const had = best.get(o.service);
		if (!had || (had.expiresAt !== null && (o.expiresAt === null || o.expiresAt > had.expiresAt))) best.set(o.service, o);
	}
	return [...best.values()];
}

/** The show as the site keeps it, or null when it isn't one it can read. */
export function toTitle(raw: unknown, rank: number | null = null): NewTitle | null {
	const read = showSchema.safeParse(raw);
	if (!read.success) return null;
	const s = read.data;
	const cast = s.cast ?? [], directors = (s.directors?.length ? s.directors : s.creators) ?? [];
	const people = new Map([...cast, ...directors].map((name) => [searchable(name), name]));
	people.delete("");
	return {
		id: s.id, kind: s.showType, name: s.title, search: searchable(s.title) || s.title.toLowerCase(), year: s.releaseYear ?? s.firstAirYear ?? null, overview: s.overview ?? "",
		runtime: s.runtime || null, seasons: s.seasonCount || null, rating: s.rating || null, genres: s.genres.map((g) => g.id).filter(isGenre), cast, directors,
		people: [...people].map(([search, name]) => ({ name, search })), poster: s.imageSet?.verticalPoster?.w360 ?? null, tall: s.imageSet?.verticalBackdrop?.w720 ?? null,
		wide: s.imageSet?.horizontalBackdrop?.w1080 ?? null, rank, offers: offersOf(s.streamingOptions?.au ?? []),
	};
}

/** When titles arrived on services the site shows, from the film API's "new" changes. */
export function toArrivals(changes: unknown[]): Arrival[] {
	return changes.flatMap((raw) => {
		const read = changeSchema.safeParse(raw);
		if (!read.success || !read.data.timestamp || !isIncluded(read.data.service.id, read.data.streamingOptionType)) return [];
		return [{ titleId: read.data.showId, service: read.data.service.id, at: iso(read.data.timestamp) }];
	});
}
