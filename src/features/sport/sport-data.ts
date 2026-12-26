// Which service shows each sport, kept by hand (docs/runbooks/sport-rights.md has the sources): there's no free source of
// Australian sports listings. Update CHECKED with every look, even when nothing changed.
export const CHECKED = "26 December 2026";
export interface Shown { service: string; what: string }
export interface Sport { name: string; shown: Shown[] }

export const SPORTS: readonly Sport[] = [
	{ name: "AFL", shown: [{ service: "kayo", what: "Every home and away game" }, { service: "sevenplus", what: "Some games, and the Grand Final" }] },
	{ name: "NRL", shown: [{ service: "kayo", what: "Every home and away game" }, { service: "ninenow", what: "Some games, and the Grand Final" }] },
	{ name: "Cricket", shown: [{ service: "kayo", what: "Tests and the Big Bash" }, { service: "sevenplus", what: "Some Tests and Big Bash games" }] },
	{ name: "NBA", shown: [{ service: "leaguepass", what: "Every game" }, { service: "disney", what: "ESPN's games, the playoffs and the Finals" }, { service: "kayo", what: "ESPN's games" }, { service: "prime", what: "Some games, mostly Saturday mornings" }] },
	{ name: "NBL", shown: [{ service: "disney", what: "ESPN's games" }, { service: "kayo", what: "ESPN's games" }] },
	{ name: "Premier League", shown: [{ service: "stansport", what: "Every game" }] },
	{ name: "Champions League", shown: [{ service: "stansport", what: "Live games" }] },
	{ name: "A-League", shown: [{ service: "paramount", what: "Every game" }] },
	{ name: "Formula 1", shown: [{ service: "kayo", what: "Live races" }] },
	{ name: "MotoGP and Supercars", shown: [{ service: "kayo", what: "Live races" }] },
	{ name: "Tennis majors", shown: [{ service: "ninenow", what: "The Australian Open and Wimbledon" }, { service: "stansport", what: "The majors" }] },
	{ name: "Super Rugby", shown: [{ service: "stansport", what: "Live games" }] },
	{ name: "UFC", shown: [{ service: "paramount", what: "Fight Nights and preliminary cards" }, { service: "kayo", what: "Numbered events' main cards, pay per view" }] },
	{ name: "NFL", shown: [{ service: "disney", what: "ESPN's games" }] },
	{ name: "Boxing", shown: [{ service: "dazn", what: "Live fights" }] },
];
