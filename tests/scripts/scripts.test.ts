import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script, without types
import { newestChange } from "../../scripts/changelog.mjs";
// @ts-expect-error a plain script, without types
import { sourceProblems } from "../../scripts/rules.mjs";
import { readFileSync } from "node:fs";

describe("the release scripts", () => {
	it("read the changelog's newest line, and refuse one that isn't in its form", () => {
		expect(newestChange("# Changelog\n\n## 26 Dec 2026\n- [Fix] **Find:** Accents work\n- [Fix] **Home:** Older")).toBe("Find: Accents work");
		expect(newestChange("## 26 Dec 2026\n- did a thing")).toBeNull();
		expect(newestChange(readFileSync("CHANGELOG.md", "utf8"))).not.toBeNull();
	});
	it("catch SQL, env, the clock and swallowed errors where they don't belong", () => {
		expect(sourceProblems("src/features/find/find-service.ts", 'db.prepare("x"); env.KEY; new Date(); try {} catch {}')).toHaveLength(4);
		expect(sourceProblems("src/features/find/usage-repository.ts", 'db.prepare("x")')).toEqual([]);
	});
});
