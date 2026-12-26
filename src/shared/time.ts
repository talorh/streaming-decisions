const ZONE = "Australia/Melbourne";
export const DAY_MS = 86_400_000;

/** "2026-12-26": the day in Melbourne, for daily counts. */
export function melbourneDay(at: Date): string {
	const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
	return `${p.year}-${p.month}-${p.day}`;
}

/** How long until a title leaves: "Last day", "Tomorrow", "6 days left". */
export function daysLeft(iso: string, now: Date): string {
	const days = Math.round((Date.parse(melbourneDay(new Date(iso))) - Date.parse(melbourneDay(now))) / DAY_MS);
	return days <= 0 ? "Last day" : days === 1 ? "Tomorrow" : `${days} days left`;
}
