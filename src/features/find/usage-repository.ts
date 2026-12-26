import { melbourneDay } from "../../shared/time.ts";

export const SITE = "site";
/** Counts one more use for each of `who` today, and gives their counts in the same order. */
export async function countUse(db: D1Database, who: string[], now: Date): Promise<number[]> {
	const day = melbourneDay(now);
	const counted = await db.batch<{ uses: number }>(who.map((w) => db.prepare("INSERT INTO ai_usage (day, who, uses) VALUES (?1, ?2, 1) ON CONFLICT (day, who) DO UPDATE SET uses = uses + 1 RETURNING uses").bind(day, w)));
	return counted.map((r) => r.results[0]?.uses ?? 1);
}
/** Days before this one aren't needed. */
export async function clearOldUse(db: D1Database, now: Date): Promise<void> {
	await db.prepare("DELETE FROM ai_usage WHERE day < ?").bind(melbourneDay(now)).run();
}
