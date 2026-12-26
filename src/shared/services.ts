// The services the site knows: the ones the film API lists for Australia, and the sport-only ones it doesn't. `ask` is
// the film API's name for the part that's included (never rent, buy or an add-on); null for a sport-only service.
export type ServiceGroup = "paid" | "free" | "sport";
export interface Service { id: string; name: string; group: ServiceGroup; ask: string | null; usual: boolean }

const paid = (id: string, name: string, usual = false): Service => ({ id, name, group: "paid", ask: `${id}.subscription`, usual });
const free = (id: string, name: string, usual = true): Service => ({ id, name, group: "free", ask: `${id}.free`, usual });
const sport = (id: string, name: string): Service => ({ id, name, group: "sport", ask: null, usual: false });

export const SERVICES: readonly Service[] = [
	paid("netflix", "Netflix", true), paid("stan", "Stan", true), paid("binge", "Binge", true), paid("disney", "Disney+", true),
	paid("prime", "Prime Video", true), paid("hbo", "HBO Max", true), paid("apple", "Apple TV", true), paid("paramount", "Paramount+", true),
	paid("britbox", "BritBox"), paid("acorntv", "Acorn TV"), paid("amc", "AMC+"), paid("shudder", "Shudder"), paid("crunchyroll", "Crunchyroll"),
	paid("hayu", "hayu"), paid("mubi", "MUBI"), paid("kanopy", "Kanopy"),
	free("abciview", "ABC iview"), free("sbsondemand", "SBS On Demand"), free("sevenplus", "7plus"), free("ninenow", "9Now"), free("ten", "10"), free("tubi", "Tubi"),
	sport("kayo", "Kayo Sports"), sport("stansport", "Stan Sport"), sport("leaguepass", "NBA League Pass"), sport("dazn", "DAZN"),
];
export const GROUPS: ReadonlyArray<{ group: ServiceGroup; name: string }> = [
	{ group: "paid", name: "Subscriptions" }, { group: "free", name: "Free" }, { group: "sport", name: "Sport" },
];

const BY_ID = new Map(SERVICES.map((s) => [s.id, s]));
export const serviceName = (id: string): string => BY_ID.get(id)?.name ?? id;
export const USUAL: readonly string[] = SERVICES.filter((s) => s.usual).map((s) => s.id);
/** What the film API is asked for: each service's included part. */
export const ASKED: string = SERVICES.flatMap((s) => (s.ask ? [s.ask] : [])).join(",");
/** Whether the film API's offer of this type on this service is one the site shows. */
export const isIncluded = (service: string, type: string): boolean => BY_ID.get(service)?.ask === `${service}.${type}`;

export const SERVICES_COOKIE = "services";
/** The services switched on, from the cookie: only ones the site knows, and the usual ones before any choice. */
export function chosenServices(cookie: string | null): string[] {
	if (cookie === null) return [...USUAL];
	const wanted = new Set(cookie.split("."));
	return SERVICES.filter((s) => wanted.has(s.id)).map((s) => s.id);
}
