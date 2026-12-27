import { describe, expect, it } from "vitest";
import { client } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const READ = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, meaning: "A silly golf story." };
const alone = (id: string) => ({ cast: [`Actor ${id}`], directors: [`Director ${id}`] });
const NAMES = ["Fairway", "Pins", "Dodge", "Big Whistle", "Hoop Dream", "Clown", "Cold Case", "Old Pals"];
const catalogue = () => NAMES.map((name, i) => show(String(i + 1), name, alone(String(i + 1))));
type Made = Awaited<ReturnType<typeof setUp>>;
/** The AI picking these from the list it's given. */
const picks = (ai: Made["ai"], ...names: string[]) => () => ({ picks: names.map((name) => ({ title: Number(ai.list.match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]), fit: 95, why: "Good." })) });
const setUp = async (more: ReturnType<typeof show>[] = []) => {
	const made = createTestDeps();
	await keep(made.deps, [...catalogue(), ...more]);
	made.index.near = ["1"];
	made.ai.suited = NAMES;
	made.ai.answers = [READ, () => ({ picks: [{ title: Number(made.ai.list.match(/(\d+)\. Fairway \(/)?.[1]), fit: 95, why: "Good." }] })];
	return made;
};
const ask = async (deps: Made["deps"], services = "netflix") => ((await (await (await client(deps, { services })).postJson("/api/suggest", { q: "golf movie comedy" })).json()) as { data: { html: string } }).data.html;
/** Each row's heading, and what's in it. */
const rows = (page: string) => page.split('<section class="row">').slice(1).map((r) => [r.match(/<h2>(.*?)<\/h2>/)?.[1], ...[...r.matchAll(/title\/(\d+)"/g)].map((m) => m[1])]);

describe("other ideas", () => {
	it("are arranged from what the AI knows that's really on their services, each once and without the matches", async () => {
		const { deps, ai } = await setUp([show("20", "Elsewhere", { ...alone("20"), streamingOptions: { au: [option("stan")] } })]);
		ai.suited = [...NAMES, "Elsewhere", "Not A Real Film"];
		ai.ideas = (n) => ({ rows: [
			{ heading: "Silly sports teams", titles: n("Pins", "Fairway", "Dodge", "Elsewhere", "Big Whistle") }, { heading: "Too few of these", titles: n("Pins", "Clown", "Hoop Dream") },
			{ heading: "Mates — behaving badly", titles: n("Clown", "Old Pals", "Hoop Dream") }, { heading: "Broken" },
		] });
		expect(rows(await ask(deps))).toEqual([["Silly sports teams", "2", "3", "4"], ["Mates, behaving badly", "6", "8", "5"]]);
		expect(ai.ideasAsked).toMatch(/golf movie comedy[\s\S]*A silly golf story[\s\S]*The matches: Fairway/);
		expect(ai.ideasAsked).not.toMatch(/\d\. (Fairway|Elsewhere|Not A Real Film)/);
	});

	it("add a row for the star two matches share, from the cast lists, without documentaries, and never one the AI made up", async () => {
		const sandy = { cast: ["Sandy Adams", "Else"], directors: ["Else"] };
		const { deps, ai } = await setUp([show("30", "Swim", sandy), show("31", "Wed", sandy), show("32", "Dad", sandy), show("33", "Golfer", sandy), show("34", "Golfer 2", sandy), show("35", "About Sandy", { ...sandy, genres: genres("documentary") })]);
		ai.suited = [...NAMES, "Golfer", "Golfer 2"];
		ai.ideas = (n) => ({ rows: [{ heading: "Silly sports teams", titles: n("Pins", "Dodge", "Big Whistle") }, { heading: "Sandy Adams at his silliest", titles: n("Cold Case", "Clown", "Fairway") }, { heading: "Mates behaving badly", titles: n("Clown", "Old Pals", "Hoop Dream") }] });
		ai.answers = [READ, picks(ai, "Golfer", "Golfer 2")];
		expect(rows(await ask(deps))).toEqual([["Silly sports teams", "2", "3", "4"], ["More with Sandy Adams", "30", "31", "32"], ["Mates behaving badly", "6", "8", "5"]]);
		ai.asked = [];
		ai.answers = [READ, picks(ai, "Fairway")];
		expect(await ask(deps)).not.toContain("More with");
	});

	it("add the star of the title they mean when the AI says so, what it named first", async () => {
		const sandy = { cast: ["Sandy Adams"], directors: ["Else"] };
		const { deps, ai } = await setUp([show("30", "Swim", sandy), show("31", "Wed", sandy), show("32", "Dad", sandy), show("33", "Golfer", sandy)]);
		ai.suited = ["Dad"];
		ai.ideas = () => ({ rows: [], star: "SANDY ADAMS" });
		ai.answers = [{ ...READ, means: { name: "Golfer", year: 2010 } }, picks(ai, "Golfer")];
		expect(rows(await ask(deps))[0]).toEqual(["More with Sandy Adams", "32", "30", "31"]);
	});

	it("keep to what the question rules out, and to children's titles for children", async () => {
		const { deps, ai } = await setUp([show("40", "Gory", { ...alone("40"), genres: genres("horror") }), show("41", "Kind Bear", { ...alone("41"), genres: genres("family") })]);
		ai.suited = ["Gory", "Kind Bear", ...NAMES];
		ai.ideas = (n) => ({ rows: [{ heading: "All sorts", titles: n("Gory", "Pins", "Dodge", "Clown", "Kind Bear") }] });
		ai.answers = [{ ...READ, avoid: ["horror"] }, { picks: [] }];
		expect(rows(await ask(deps))[0]).toEqual(["All sorts", "2", "3", "6", "41"]);
		ai.asked = [];
		ai.answers = [{ ...READ, kids: true }, { picks: [] }];
		expect(await ask(deps)).not.toMatch(/title\/(2|3|40)"/);
	});

	it("when there's only one, add what else the AI named, without asking it more", async () => {
		const { deps, ai } = await setUp();
		ai.ideas = (n) => ({ rows: [{ heading: "Silly sports teams", titles: n("Pins", "Dodge", "Big Whistle") }] });
		expect(rows(await ask(deps))).toEqual([["Silly sports teams", "2", "3", "4"], ["More along those lines", "5", "6", "7", "8"]]);
		expect(ai.likeAsked).toHaveLength(0);
	});

	it("show a name once, though it's a film and a series", async () => {
		const { deps, ai } = await setUp([show("60", "Pins", { ...alone("60"), showType: "series" }), show("61", "Fairway", { ...alone("61"), showType: "series" })]);
		ai.ideas = () => ({ rows: [{ heading: "Silly sports teams", titles: Array.from({ length: 40 }, (_, i) => i + 1) }] });
		const [first] = rows(await ask(deps));
		expect(first?.filter((id) => id === "2" || id === "60")).toHaveLength(1);
		expect(first).not.toContain("61");
	});

	it("are still there when the AI names and arranges nothing", async () => {
		const { deps, ai } = await setUp();
		ai.suited = [];
		ai.answers = [{ ...READ, similar: ["Fairway"] }, picks(ai, "Fairway")];
		const made = rows(await ask(deps));
		expect(made.length).toBeGreaterThan(0);
		expect(made[0]?.[0]).toBe("Close to Fairway");
	});

	it("when there are too few, use what's like the best match, still keeping to what they said", async () => {
		const lead = { cast: ["Actor 1"] };
		const { deps, ai, index } = await setUp([show("40", "Gory", { ...alone("40"), genres: genres("crime") }), ...["50", "51", "52"].map((id) => show(id, `Same Lead ${id}`, lead))]);
		index.near = ["1", "2", "3", "4", "5", "6", "7", "8", "40"];
		const numbers = (...names: string[]) => names.map((name) => Number(ai.likeAsked.at(-1)?.match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]));
		ai.suited = [];
		ai.answers = [{ ...READ, avoid: ["crime"] }, picks(ai, "Fairway")];
		ai.likes = [() => ({ closest: numbers("Gory", "Pins", "Dodge", "Big Whistle"), star: "Actor 1", rows: [{ heading: "Mates behaving badly", titles: numbers("Clown", "Old Pals", "Hoop Dream") }] })];
		expect(rows(await ask(deps))).toEqual([["More like Fairway", "2", "3", "4"], ["Mates behaving badly", "6", "8", "5"]]);
	});
});
