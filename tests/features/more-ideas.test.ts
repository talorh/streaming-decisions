import { describe, expect, it } from "vitest";
import { client } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const READ = { kind: null, genres: [], avoid: [], max_minutes: null, min_year: null, max_year: null, kids: false, meaning: "A silly golf story." };
const named = (...names: string[]) => names.map((name) => ({ name, year: 2010 }));
const alone = (id: string) => ({ cast: [`Actor ${id}`], directors: [`Director ${id}`] });
const NAMES = ["Fairway", "Pins", "Dodge", "Big Whistle", "Hoop Dream", "Clown", "Cold Case", "Old Pals"];
const catalogue = () => NAMES.map((name, i) => show(String(i + 1), name, alone(String(i + 1))));
const setUp = async (more: ReturnType<typeof show>[] = []) => {
	const made = createTestDeps();
	await keep(made.deps, [...catalogue(), ...more]);
	made.index.near = ["1"];
	made.ai.answers = [READ, { picks: [{ n: 1, fit: 95, why: "Good." }], more: [{ heading: "Weak ones", titles: [2, 3] }] }];
	return made;
};
const ask = async (deps: Parameters<typeof client>[0], services = "netflix") => ((await (await (await client(deps, { services })).postJson("/api/suggest", { q: "golf movie comedy" })).json()) as { data: { html: string } }).data.html;
/** Each row's heading, and what's in it. */
const rows = (page: string) => page.split('<section class="row">').slice(1).map((r) => [r.match(/<h2>(.*?)<\/h2>/)?.[1], ...[...r.matchAll(/title\/(\d+)"/g)].map((m) => m[1])]);

describe("other ideas", () => {
	it("come from what the AI knows, and only what's really on their services, each once", async () => {
		const { deps, ai } = await setUp([show("20", "Elsewhere", { ...alone("20"), streamingOptions: { au: [option("stan")] } })]);
		ai.ideas = { groups: [
			{ heading: "Silly sports teams", titles: named("Pins", "Fairway", "Dodge", "Not A Real Film", "Elsewhere", "Big Whistle") },
			{ heading: "Too few of these", titles: named("Pins", "Clown", "Hoop Dream") },
			{ heading: "Mates behaving badly", titles: named("Clown", "Old Pals", "Hoop Dream") }, { heading: "Broken" },
		] };
		expect(rows(await ask(deps))).toEqual([["Silly sports teams", "2", "3", "4"], ["Mates behaving badly", "6", "8", "5"]]);
		expect(ai.ideasAsked).toMatch(/golf movie comedy[\s\S]*A silly golf story/);
	});

	it("a row about someone only has what they're really in", async () => {
		const sandy = { cast: ["Sandy Adams"], directors: ["Else"] };
		const { deps, ai } = await setUp([show("30", "Swim", sandy), show("31", "Wed", sandy), show("32", "Dad", sandy)]);
		ai.ideas = { groups: [{ heading: "More with Sandy Adams", person: "Sandy Adams", titles: named("Swim", "Clown", "Wed", "Dad") }, { heading: "Silly sports teams", titles: named("Pins", "Dodge", "Big Whistle") }] };
		expect(rows(await ask(deps))[0]).toEqual(["More with Sandy Adams", "30", "31", "32"]);
	});

	it("add a row for the star two of the best matches share, from the cast lists and without documentaries", async () => {
		const sandy = { cast: ["Sandy Adams", "Else"], directors: ["Else"] };
		const { deps, ai } = await setUp([show("30", "Swim", sandy), show("31", "Wed", sandy), show("32", "Dad", sandy), show("33", "Golfer", sandy), show("34", "Golfer 2", sandy), show("35", "About Sandy", { ...sandy, genres: genres("documentary") })]);
		const best = (...names: string[]) => () => ({ picks: names.map((name) => ({ n: Number(ai.list.match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]), fit: 95, why: "Good." })) });
		ai.ideas = { groups: [{ heading: "Silly sports teams", titles: named("Pins", "Dodge", "Big Whistle") }, { heading: "Mates behaving badly", titles: named("Clown", "Old Pals", "Hoop Dream") }] };
		ai.answers = [{ ...READ, similar: ["Golfer", "Golfer 2"] }, best("Golfer", "Golfer 2")];
		expect(rows(await ask(deps))).toEqual([["Silly sports teams", "2", "3", "4"], ["More with Sandy Adams", "30", "31", "32"], ["Mates behaving badly", "6", "8", "5"]]);
		ai.asked = [];
		ai.answers = [{ ...READ, similar: ["Golfer", "Golfer 2"] }, best("Fairway")];
		expect((await ask(deps))).not.toContain("More with");
	});

	it("keep to what the question rules out, and to children's titles for children", async () => {
		const { deps, ai } = await setUp([show("40", "Gory", { ...alone("40"), genres: genres("horror") }), show("41", "Kind Bear", { ...alone("41"), genres: genres("family") })]);
		ai.ideas = { groups: [{ heading: "All sorts", titles: named("Gory", "Pins", "Dodge", "Clown", "Kind Bear") }, { heading: "More of them", titles: named("Old Pals", "Hoop Dream", "Cold Case") }] };
		ai.answers = [{ ...READ, avoid: ["horror"] }, { picks: [] }];
		expect(rows(await ask(deps))[0]).toEqual(["All sorts", "2", "3", "6", "41"]);
		ai.asked = [];
		ai.answers = [{ ...READ, kids: true }, { picks: [] }];
		expect(await ask(deps)).not.toMatch(/title\/(2|3|40)"/);
	});

	it("when there are too few, use what's like the best match, still keeping to what they said", async () => {
		const lead = { cast: ["Actor 1"] };
		const { deps, ai, index } = await setUp([show("40", "Gory", { ...alone("40"), genres: genres("crime") }), ...["50", "51", "52"].map((id) => show(id, `Same Lead ${id}`, lead))]);
		index.near = ["1", "2", "3", "4", "5", "6", "7", "8", "40"];
		const numbers = (...names: string[]) => names.map((name) => Number(ai.likeAsked.at(-1)?.match(new RegExp(`(\\d+)\\. ${name} \\(`))?.[1]));
		const like = () => [() => ({ closest: numbers("Gory", "Pins", "Dodge", "Big Whistle"), star: "Actor 1", rows: [{ heading: "Mates behaving badly", titles: numbers("Clown", "Old Pals", "Hoop Dream") }] })];
		ai.answers = [{ ...READ, avoid: ["crime"] }, { picks: [{ n: 1, fit: 95, why: "Good." }], more: [{ heading: "Weak ones", titles: [2, 3] }] }];
		ai.likes = like();
		expect(rows(await ask(deps))).toEqual([["More like Fairway", "2", "3", "4"], ["Mates behaving badly", "6", "8", "5"]]);
	});

	it("fall back to the rows made with the picks only when there's nothing else", async () => {
		const { deps, ai } = await setUp();
		ai.answers = [READ, () => ({ picks: [], more: [{ heading: "Weak ones", titles: [1, 2] }] })];
		ai.ideas = null;
		expect(rows(await ask(deps)).map((r) => r[0])).toEqual(["Weak ones"]);
		ai.asked = [];
		ai.ideas = { groups: [{ heading: "Mates behaving badly", titles: named("Clown", "Old Pals", "Hoop Dream") }] };
		expect(rows(await ask(deps)).map((r) => r[0])).toEqual(["Mates behaving badly"]);
	});
});
