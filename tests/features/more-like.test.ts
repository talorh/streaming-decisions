import { describe, expect, it } from "vitest";
import { moreLike } from "../../src/features/title/more-like.ts";
import { requireTitle } from "../../src/features/catalogue/title-repository.ts";
import { createTestDeps } from "../helpers/fakes.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";

const by = (name: string, ...g: string[]) => ({ cast: [name], directors: [`${name} Maker`], genres: genres(...g) });
const shows = () => [
	show("1", "Hoop Dream", by("Lead", "comedy", "family")), show("2", "Popular Comedy", by("A", "comedy")), show("3", "Hoop Dream 2", by("Lead", "comedy", "family")),
	show("4", "Court Kids", by("B", "comedy", "family")), show("5", "Other Family Film", by("C", "family", "comedy")), show("6", "Clown Horror", by("Lead", "horror", "comedy")),
	show("7", "Not On Theirs", { ...by("Lead", "comedy", "family"), streamingOptions: { au: [option("stan")] } }), show("8", "Desk Job", by("D", "comedy")), show("9", "Desk Job Too", by("E", "comedy")),
];

describe("more like this", () => {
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
