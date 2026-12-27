import { describe, expect, it } from "vitest";
import { onTheList } from "../../src/shared/on-the-list.ts";

const list = ["Downton Abbey", "Jumanji", "Sanditon", "12 Angry Men", "Pride and Prejudice"].map((name) => ({ name }));
const got = (said: unknown) => onTheList(list, said)?.name ?? null;

describe("a title the AI chose from a numbered list", () => {
	it("goes by the name when the number beside it is another title's", () => {
		expect(got("3 Sanditon")).toBe("Sanditon");
		expect(got("2 Sanditon")).toBe("Sanditon");
		expect(got("2. Pride and Prejudice (2005)")).toBe("Pride and Prejudice");
	});
	it("takes a number or a name alone", () => {
		expect(got(2)).toBe("Jumanji");
		expect(got("2")).toBe("Jumanji");
		expect(got("12 Angry Men")).toBe("12 Angry Men");
		expect(got("jumanji")).toBe("Jumanji");
	});
	it("is nothing when the name isn't there, whatever its number", () => {
		expect(got("2 The Crown")).toBeNull();
		expect(got(99)).toBeNull();
		expect(got(null)).toBeNull();
	});
});
