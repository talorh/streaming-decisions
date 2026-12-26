// A series stays together: when one of its titles is a strong match, the AI can still pass over the others, so code adds
// them where there's room. One that's only on a service the family has switched off is named, so it isn't just missing.
import type { AppDeps } from "../../app/deps.ts";
import { SERVICES } from "../../shared/services.ts";
import { clip } from "../../shared/words.ts";
import type { Card } from "../catalogue/catalogue-repository.ts";
import type { Filters } from "./ask-prompts.ts";
import type { Pick } from "./ask-service.ts";
import { type Searches, searchesFor } from "./searches.ts";

const STRONG = 70, MOST_EACH = 2, IN_SERIES = 6;
export const SEQUEL_FIT = 75;

/** `leave`: titles not to add, as the AI scored them low or they're the one the family wants others like. */
export async function withSeries(search: Searches, picks: Pick[], leave: Set<string>, most: number): Promise<Pick[]> {
	const all = [...picks];
	for (const p of picks.filter((x) => (x.fit ?? 0) >= STRONG)) {
		if (all.length >= most) break;
		const series = await search.sameSeries(p.title, IN_SERIES), had = (t: Card) => all.some((x) => x.title.id === t.id);
		const room = Math.min(most - all.length, MOST_EACH - series.filter(had).length);
		const fit = Math.min(SEQUEL_FIT, p.fit ?? 0);
		all.push(...series.filter((t) => !had(t) && !leave.has(t.id)).slice(0, Math.max(0, room)).map((title) => ({ title, why: clip(title.overview, 130), fit })));
	}
	return all.sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0));
}

const switchedOffIds = (services: string[]) => SERVICES.map((s) => s.id).filter((id) => !services.includes(id));

/** The title they mean, when it's on a service that's off. */
export const elsewhere = async (deps: AppDeps, f: Filters, services: string[]): Promise<Card | null> =>
	(f.means && (await searchesFor(deps, f, switchedOffIds(services)).called(f.means.name, f.means.year))[0]) ?? null;

/** Others in the best match's series that are only on services that are off. */
export async function switchedOff(deps: AppDeps, f: Filters, services: string[], picks: Pick[], leave: Set<string>): Promise<Card[]> {
	const best = picks[0], off = switchedOffIds(services);
	if (!best || (best.fit ?? 0) < STRONG || !off.length) return [];
	const [there, here] = await Promise.all([searchesFor(deps, f, off), searchesFor(deps, f, services)].map((s) => s.sameSeries(best.title, IN_SERIES)));
	const on = new Set([...picks.map((p) => p.title.id), ...(here ?? []).map((t) => t.id), ...leave]);
	return (there ?? []).filter((t) => !on.has(t.id)).slice(0, MOST_EACH);
}
