// What a family does on the site, as a browser sees it. Each gets a fresh browser context.
import assert from "node:assert/strict";

const noOverflow = async (page) => assert.deepEqual(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "the page scrolls sideways");
const names = (page, css) => page.locator(css).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

export const SCENARIOS = [
	{ name: "every page fits the screen", async run({ page, base }) {
		for (const path of ["/", "/browse?genre=comedy", "/browse?kind=series", "/find", "/find?q=laugh", "/services", "/about", "/title/1", "/title/999"]) {
			await page.goto(base + path);
			await noOverflow(page);
		}
	} },
	{ name: "genre chips show their whole names", async run({ page, base }) {
		await page.goto(`${base}/browse`);
		const cut = await page.locator(".chips .chip").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
		assert.deepEqual(cut, []);
	} },
	{ name: "each service shows its own colour", async run({ page, base }) {
		await page.goto(`${base}/services`);
		const colours = await page.locator(".switch .tag").evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
		assert.ok(colours.length > 10, "the services are missing");
		assert.equal(new Set(colours).size, colours.length, "two services share a colour");
		assert.ok(!colours.includes("rgb(136, 136, 136)"), "a service has no colour");
	} },
	{ name: "switching a service off takes its titles away", async run({ page, base }) {
		await page.goto(`${base}/browse?genre=mystery`);
		assert.equal((await names(page, ".grid .card")).length, 1);
		await page.goto(`${base}/services`);
		await page.locator("label", { has: page.locator('input[value="stan"]') }).click();
		await page.getByText("Saved.").waitFor();
		await page.goto(`${base}/browse?genre=mystery`);
		await page.getByText("Nothing here on your services").waitFor();
	} },
	{ name: "describing something gets picks with reasons", async run({ page, base, site }) {
		site.index.near = ["1", "2"];
		site.ai.answers = [{ kind: "movie" }, { picks: [{ title: 2, fit: 95, why: "Silly from start to finish." }] }];
		site.ai.ideas = () => ({ rows: [{ heading: "More easy laughs", titles: [2, 3, 4, 5] }] });
		await page.goto(base);
		await page.locator("#q").fill("something funny for tonight");
		await page.locator("#q").press("Enter");
		await page.getByText("Silly from start to finish.").waitFor();
		await page.getByText("Spot on").waitFor();
		await page.getByRole("heading", { name: "More easy laughs" }).waitFor();
		await noOverflow(page);
		await page.locator(".pick").click();
		await page.locator("#watch .go").first().waitFor();
	} },
	{ name: "going back to suggestions shows them again without asking again", async run({ page, base, site }) {
		site.index.near = ["1", "2"];
		site.ai.answers = [{ kind: "movie" }, { picks: [{ title: 1, fit: 95, why: "Silly from start to finish." }] }];
		await page.goto(`${base}/find?q=something+funny+for+tonight`, { referer: `${base}/` });
		await page.locator(".pick").click();
		await page.waitForURL("**/title/*");
		const asked = site.ai.asked.length;
		await page.locator("[data-back]").click();
		await page.getByText("Silly from start to finish.").waitFor();
		assert.equal(site.ai.asked.length, asked);
	} },
	{ name: "a link from somewhere else waits to be asked", async run({ page, base, site }) {
		site.index.near = ["1"];
		site.ai.answers = [{ kind: "movie" }, { picks: [{ title: 1, fit: 95, why: "Silly from start to finish." }] }];
		await page.goto(`${base}/find?q=something+funny+for+tonight`);
		const button = page.getByRole("button", { name: "Get suggestions" });
		await button.waitFor();
		assert.equal(site.ai.asked.length, 0);
		await button.click();
		await page.getByText("Silly from start to finish.").waitFor();
	} },
	{ name: "the box takes a long description, in lines, and grows with it", async run({ page, base, site }) {
		site.index.near = ["1"];
		site.ai.answers = [{ kind: "movie" }, { picks: [{ title: 1, why: "Everyone will like it." }] }];
		await page.goto(`${base}/find`);
		const box = page.locator("#q"), height = () => box.evaluate((e) => e.offsetHeight), before = await height();
		assert.ok(before >= 130, `only ${before}px tall`);
		const said = Array.from({ length: 12 }, () => "Nothing gory, and Nan has to like it too.").join(" ");
		await box.fill(said);
		await box.press("Shift+Enter");
		await box.pressSequentially("Under two hours.");
		await noOverflow(page);
		await box.press("Enter");
		await page.getByText("Everyone will like it.").waitFor();
		assert.match(site.ai.asked[0].question, /^Nothing gory[\s\S]*Under two hours\.$/);
		assert.match(await box.inputValue(), /Under two hours\.$/);
	} },
	{ name: "too many questions says so and offers another try", async run({ page, base, site }) {
		site.fake.allowed = false;
		await page.goto(`${base}/find?q=something+funny+for+tonight`, { referer: `${base}/` });
		await page.getByText("Wait a minute").waitFor();
		await page.getByRole("link", { name: "Try again" }).waitFor();
	} },
	{ name: "an actor's name finds what they're in", async run({ page, base }) {
		await page.goto(`${base}/find?q=toni+collette`);
		await page.getByRole("heading", { name: "Toni Collette on your services" }).waitFor();
		assert.equal((await names(page, ".grid .card")).length, 1);
	} },
	{ name: "Show more adds the next page in place", async run({ page, base }) {
		await page.goto(`${base}/browse?genre=comedy`);
		await page.locator("#more").click();
		await page.waitForFunction(() => document.querySelectorAll("#grid .card").length === 60);
		assert.equal(await page.locator("#more").count(), 0);
	} },
	{ name: "Back from a title returns to where it was opened", async run({ page, base }) {
		await page.goto(`${base}/browse?genre=comedy`);
		await page.locator(".card").first().click();
		await page.waitForURL("**/title/*");
		await page.locator("[data-back]").click();
		await page.waitForURL("**/browse?genre=comedy");
	} },
	{ name: "a poster that can't load leaves the title's name", async run({ page, base }) {
		await page.route("https://cdn.movieofthenight.com/**", (r) => r.fulfill({ status: 403, body: "" }));
		await page.goto(`${base}/browse?genre=comedy`);
		// Only the first: posters further down wait to be scrolled to.
		await page.waitForFunction(() => !document.querySelector(".card").querySelector("img"));
		assert.equal(await page.locator(".card .poster b").first().textContent(), "Laugh 1");
	} },
	{ name: "nobody without a pass gets past the door", async run({ page, base, site }) {
		site.state.pass = false;
		await page.goto(`${base}/browse?genre=comedy`);
		await page.getByRole("heading", { name: "What are we watching?" }).waitFor();
		assert.match(page.url(), /\/check\?next=%2Fbrowse%3Fgenre%3Dcomedy$/);
		await noOverflow(page);
	} },
	{ name: "the desktop view has a sidebar and can switch to the phone's", only: "desktop", async run({ page, base }) {
		await page.goto(base);
		const bar = () => page.locator(".tabs").evaluate((e) => getComputedStyle(e).position);
		assert.equal(await bar(), "static");
		await page.getByRole("button", { name: "More titles" }).first().waitFor({ state: "attached" });
		await page.getByRole("button", { name: "Use the phone view" }).click();
		assert.equal(await bar(), "fixed");
		await page.reload();
		assert.equal(await bar(), "fixed");
		await page.getByRole("button", { name: "Use the computer view" }).click();
		assert.equal(await bar(), "static");
	} },
];
