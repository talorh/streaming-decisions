import { describe, expect, it } from "vitest";
import { daysLeft, melbourneDay } from "../../src/shared/time.ts";
import { clip, count, runtimeWords, searchable } from "../../src/shared/words.ts";

describe("words and times", () => {
	it("makes text searchable", () => {
		expect(searchable("Spider-Man: No Way Home")).toBe("spider man no way home");
		expect(searchable("  Schitt's Creek!  ")).toBe("schitts creek");
		expect(searchable("Pokémon")).toBe("pokemon");
		expect(searchable("100%_")).toBe("100");
	});
	it("says lengths and counts plainly", () => {
		expect([runtimeWords(52), runtimeWords(120), count(1, "season"), count(3, "season")]).toEqual(["52m", "2h 0m", "1 season", "3 seasons"]);
		expect(clip("A short one", 50)).toBe("A short one");
		expect(clip("one two three four", 10)).toBe("one two…");
	});
	it("counts days left by Melbourne's calendar", () => {
		const now = new Date("2026-12-26T00:00:00Z");
		expect(melbourneDay(new Date("2026-12-25T13:30:00Z"))).toBe("2026-12-26");
		expect([daysLeft("2026-12-26T10:00:00Z", now), daysLeft("2026-12-26T14:00:00Z", now), daysLeft("2026-12-31T00:00:00Z", now)]).toEqual(["Last day", "Tomorrow", "5 days left"]);
	});
});
