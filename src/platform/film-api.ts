// The Streaming Availability API (Movie of the Night): what's on Australian services. 1,000 requests a month, so only
// the daily job calls it, never a page. Its last few requests of the month are left alone.
import { ASKED } from "../shared/services.ts";

/** Workers send no client name of their own, so one is named here. */
const CLIENT = "streaming-catalogue/1.0";
const BASE = "https://api.movieofthenight.com/v4";
const TIMEOUT_MS = 30_000;
/** Left unspent each month. */
export const KEEP_BACK = 20;
/** Titles in a page of a list. */
export const A_PAGE = 20;
export type ChangeKind = "new" | "removed" | "expiring";
export interface FilmPage { shows: unknown[]; changes: unknown[]; next: string | null }

export interface ListQuery { kind: "movie" | "series"; by: "popularity_1week" | "popularity_1year" | "popularity_alltime"; minYear?: number; maxYear?: number }

export class FilmQuotaSpent extends Error { override name = "FilmQuotaSpent"; }

export interface FilmPort {
	/** A page (25) of what changed since `from`: the newest first, or what leaves soonest. */
	changes(kind: ChangeKind, o: { from?: Date; cursor?: string | null }): Promise<FilmPage>;
	/** A page (20) of titles, the most popular first. */
	list(query: ListQuery, cursor?: string | null): Promise<FilmPage>;
	/** Requests left this month, or null before the first answer has said. */
	left(): number | null;
}

interface Answer { shows?: unknown[] | Record<string, unknown>; changes?: unknown[]; hasMore?: boolean; nextCursor?: string; message?: string }

export function createFilmApi(o: { key: string; fetch?: typeof fetch }): FilmPort {
	const call = o.fetch ?? fetch;
	let left = Number.POSITIVE_INFINITY;
	const get = async (what: string, path: string, query: Record<string, string>): Promise<FilmPage> => {
		if (left <= KEEP_BACK) throw new FilmQuotaSpent(`The film API has ${left} requests left this month`);
		let res: Response;
		try {
			res = await call(`${BASE}${path}?${new URLSearchParams({ country: "au", catalogs: ASKED, ...query })}`, { headers: { "User-Agent": CLIENT, "X-API-Key": o.key }, signal: AbortSignal.timeout(TIMEOUT_MS) });
		} catch (err) {
			throw new Error(`Film API ${what} didn't answer`, { cause: err });
		}
		const granted = Number(res.headers.get("x-quota-granted")), used = Number(res.headers.get("x-quota-used"));
		if (granted > 0) left = granted - used;
		const body = await res.json().catch(() => null) as Answer | null;
		if (!res.ok || !body) throw new Error(`Film API ${what} failed (${res.status}): ${body?.message ?? "not JSON"}`);
		return { shows: Array.isArray(body.shows) ? body.shows : Object.values(body.shows ?? {}), changes: body.changes ?? [], next: body.hasMore ? body.nextCursor ?? null : null };
	};
	return {
		changes: (kind, { from, cursor }) => get(`${kind} changes`, "/changes", {
			change_type: kind, item_type: "show", order_direction: kind === "expiring" ? "asc" : "desc",
			...(from ? { from: String(Math.floor(from.getTime() / 1000)) } : {}), ...(cursor ? { cursor } : {}),
		}),
		list: ({ kind, by, minYear, maxYear }, cursor) => get(`${by} ${kind}`, "/shows/search/filters", {
			show_type: kind, series_granularity: "show", order_by: by, order_direction: "desc",
			...(minYear ? { year_min: String(minYear) } : {}), ...(maxYear ? { year_max: String(maxYear) } : {}), ...(cursor ? { cursor } : {}),
		}),
		left: () => (Number.isFinite(left) ? left : null),
	};
}
