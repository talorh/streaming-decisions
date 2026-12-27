import { describe, expect, it } from "vitest";
import { moreLike } from "../../src/features/title/more-like.ts";
import { LISTS_A_HOME } from "../../src/features/title/like-lists.ts";
import { requireTitle, saveJudged } from "../../src/features/catalogue/title-repository.ts";
import { client } from "../helpers/app.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const by = (name: string, ...g: string[]) => ({ cast: [name], directors: [`${name} Maker`], genres: genres(...g) });
const shows = () => [
	show("1", "Hoop Dream", by("Lead", "comedy", "family")), show("2", "Popular Comedy", by("A", "comedy")), show("3", "Hoop Dream 2", by("Lead", "comedy", "family")),
	show("4", "Court Kids", by("B", "comedy", "family")), show("5", "Other Family Film", by("C", "family", "comedy")), show("6", "Clown Horror", by("Lead", "horror", "comedy")),
	show("7", "Not On Theirs", { ...by("Lead", "comedy", "family"), streamingOptions: { au: [option("stan")] } }), show("8", "Desk Job", by("D", "comedy")), show("9", "Desk Job Too", by("E", "comedy")),
];

describe("more like this", () => {
	it("gives one home only their share of a day's new lists", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, shows());
		/** Each time with a new pass. */
		const from = async (ip: string) => (await client(deps)).send("/title/1/like", { headers: { "CF-Connecting-IP": ip } });
		for (let i = 0; i < LISTS_A_HOME; i++) await from("1.1.1.1");
		const asked = ai.likeAsked.length;
		await from("1.1.1.1");
		expect(ai.likeAsked.length).toBe(asked);
		await from("2.2.2.2");
		expect(ai.likeAsked.length).toBeGreaterThan(asked);
	});

	it("puts the series first, then the closest story, and keeps family titles with family titles", async () => {
		const { deps, index } = createTestDeps();
		await keep(deps, shows());
		index.near = ["4", "6", "7", "2", "5"];
		const like = async (id: string) => (await moreLike(deps, await requireTitle(deps.db, id, deps.now()), ["netflix"])).map((t) => t.name);
		expect(await like("1")).toEqual(["Hoop Dream 2", "Court Kids", "Other Family Film"]);
		index.near = ["9"];
		expect(await like("8")).toEqual(["Desk Job Too", "Popular Comedy"]);
	});

	it("goes by genres and people when the index can't answer", async () => {
		const { deps, index } = createTestDeps();
		await keep(deps, shows());
		index.down = true;
		expect((await moreLike(deps, await requireTitle(deps.db, "1", deps.now()), ["netflix"])).map((t) => t.id)).toEqual(["3", "4", "5"]);
	});
});

describe("the rows on a title's page", () => {
	const page = async (deps: Parameters<typeof client>[0], services = "netflix") => (await client(deps, { services })).text("/title/1/like");
	it("adds what the AI names, keeps its choice and its reasons, and asks only once", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, [...shows(), show("10", "Fan Favourite", by("Z", "comedy", "family")), show("11", "Fan Favourite", { ...by("Y", "comedy", "family"), releaseYear: 1950 })]);
		ai.named = "1. Fan Favourite | 2011\nNot Here | 2000\nand that's all";
		ai.likes = [{ star: "lead", closest: [2, 1, 1, 99], rows: [{ heading: "Lead's silliest", titles: [2, 3, 4, 5, 6] }, { heading: "Kids — on court", titles: [2, 3, 4, 5, 6] }] }];
		const first = await page(deps);
		expect(ai.likeAsked[1]).toMatch(/\n1\. Fan Favourite \(film, 2010/);
		expect(ai.likeAsked[1]).not.toContain("Clown Horror");
		expect(first).toMatch(/More like this[\s\S]*Hoop Dream 2[\s\S]*Fan Favourite/);
		expect(first).toContain("Kids, on court");
		expect(first).not.toContain("silliest");
		expect(await page(deps)).toBe(first);
		expect(ai.likeAsked).toHaveLength(2);
		// Someone with another service sees their own part of the same choice.
		expect(await page(deps, "stan")).toContain("Not On Theirs");
		// Judging the title for children makes its rows again.
		await saveJudged(deps.db, ["1"], ["1"]);
		await page(deps);
		expect(ai.likeAsked).toHaveLength(4);
	});

	it("fills the star's row from the cast lists, and only for someone who's in it", async () => {
		const { deps, ai } = createTestDeps();
		const starring = (id: string) => show(id, `Lead ${id}`, by("Lead", "comedy", "family"));
		await keep(deps, [...shows(), starring("20"), starring("21"), starring("22")]);
		ai.likes = [{ star: "LEAD", closest: [1], rows: [] }, { star: "Somebody Else", closest: [1], rows: [] }];
		const rows = await page(deps);
		expect(rows).toMatch(/More with Lead[\s\S]*Lead 20[\s\S]*Lead 21/);
		expect(rows).not.toContain("Clown Horror");
		await saveJudged(deps.db, ["1"], ["1"]);
		expect(await page(deps)).not.toContain("More with");
	});

	it("takes out what the second look says doesn't belong", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, shows());
		ai.likes = [{ closest: [1, 2], rows: [{ heading: "Others", titles: [3] }, { heading: "Too few to show", titles: [4] }] }];
		ai.drop = [2, 99];
		const rows = await page(deps);
		expect(ai.checkAsked).toMatch(/Row: More like this\n1\. .*\n2\. (.*?) \([\s\S]*Row: Others\n3\. /);
		expect(rows).not.toContain("Too few");
		expect(rows).not.toContain(`${ai.checkAsked.match(/\n2\. (.*?) \(/)?.[1]}, on`);
		expect(rows).toContain(`${ai.checkAsked.match(/\n1\. (.*?) \(/)?.[1]}, on`);
	});

	it("falls back to the scored row when the AI can't choose, and doesn't keep that", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, shows());
		expect(await page(deps)).toMatch(/Hoop Dream 2[\s\S]*Court Kids/);
		ai.likes = [{ closest: [1], rows: [] }];
		expect(await page(deps)).not.toContain("Court Kids");
	});

	it("doesn't keep a choice with nothing real in it", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, shows());
		ai.likes = [{ closest: [98, 99], rows: [] }];
		expect(await page(deps)).toContain("Court Kids");
		ai.likes = [{ closest: [1], rows: [] }];
		expect(await page(deps)).not.toContain("Court Kids");
	});

	it("never puts anything but children's titles beside a child's", async () => {
		const { deps, ai } = createTestDeps();
		await keep(deps, shows());
		ai.named = "Clown Horror | 2010";
		await page(deps);
		expect(ai.likeAsked.at(-1)).not.toContain("Clown Horror");
	});
});
