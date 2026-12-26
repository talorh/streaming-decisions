import type { AppDeps } from "../../app/deps.ts";
import { DAY_MS, melbourneDay } from "../../shared/time.ts";
import { type Card, listCards, type Wanted } from "../catalogue/catalogue-repository.ts";

export interface HomeRow { name: string; cards: Card[]; more?: string; leaving?: true }
export interface Home { hero: Card | null; rows: HomeRow[] }

const NEW_DAYS = 10, LEAVING_DAYS = 21, A_ROW = 20;
/** A row with fewer than this looks broken, so it isn't shown. */
const FEWEST = 4;

export async function homeRows(deps: AppDeps, services: string[]): Promise<Home> {
	const now = deps.now();
	const day = (days: number) => new Date(now.getTime() + days * DAY_MS).toISOString();
	const row = async (name: string, wanted: Partial<Wanted>, more?: string, leaving?: true): Promise<HomeRow> =>
		({ name, cards: await listCards(deps.db, { services, now, limit: A_ROW, ...wanted }), ...(more ? { more } : {}), ...(leaving ? { leaving } : {}) });
	const rows = await Promise.all([
		row("Popular this week", { hot: true }),
		row("New on your services", { arrivedSince: day(-NEW_DAYS) }),
		row("Films for the whole family", { kind: "movie", genres: ["family"], without: ["horror"] }, "/browse?genre=family"),
		row("Leaving soon", { leavingBy: day(LEAVING_DAYS) }, undefined, true),
		row("Easy laughs", { kind: "movie", genres: ["comedy"], maxMinutes: 110, minRating: 60 }, "/browse?genre=comedy"),
		row("A series to get stuck into", { kind: "series", minRating: 75, genres: ["drama", "crime", "mystery"] }, "/browse?kind=series"),
		row("Crime and mystery", { genres: ["crime", "mystery"] }, "/browse?genre=mystery"),
		row("Action", { kind: "movie", genres: ["action"] }, "/browse?genre=action"),
		row("True stories", { genres: ["documentary"] }, "/browse?genre=documentary"),
		row("Highly rated", { kind: "movie", minRating: 82 }, "/browse?sort=rated"),
	]);
	// A different one each day, from the week's most popular that are any good and have a picture to fill the screen.
	const good = [...(rows[0]?.cards ?? []), ...(rows[4]?.cards ?? [])].filter((t) => t.wide !== null && t.overview !== "" && (t.rating ?? 0) >= 65).slice(0, 7);
	const hero = good[Math.floor(Date.parse(melbourneDay(now)) / DAY_MS) % Math.max(good.length, 1)] ?? null;
	return { hero, rows: rows.filter((r) => r.cards.length >= FEWEST) };
}
