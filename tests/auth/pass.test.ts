import { describe, expect, it } from "vitest";
import { PASS_MS, passCookie, readPass } from "../../src/auth/pass.ts";
import { NOW, TEST_CONFIG } from "../helpers/fakes.ts";

const value = (cookie: string) => cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";"));

describe("the pass", () => {
	it("is read back until it ends", async () => {
		const pass = value(await passCookie(TEST_CONFIG, NOW, PASS_MS));
		expect(await readPass(TEST_CONFIG, pass, NOW)).toMatch(/^[\w-]{22}$/);
		expect(await readPass(TEST_CONFIG, pass, new Date(NOW.getTime() + PASS_MS))).toBeNull();
	});

	it("isn't taken when it's changed, made up or signed with another secret", async () => {
		const pass = value(await passCookie(TEST_CONFIG, NOW, PASS_MS));
		const [id, ends, signature] = pass.split(".");
		const other = value(await passCookie({ ...TEST_CONFIG, passSecret: "other" }, NOW, PASS_MS));
		for (const bad of [`${id}.${Number(ends) + 1}.${signature}`, `x${id}.${ends}.${signature}`, `${id}.${ends}.`, `${id}.${ends}.***`, `${id}.NaN.${signature}`, "", "a.b.c", other]) {
			expect(await readPass(TEST_CONFIG, bad, NOW)).toBeNull();
		}
	});
});
