// The browser suite (npm run e2e, inside the Playwright image): every scenario on an Android phone, an iPhone (WebKit),
// Firefox and a computer, all at once, each browser with its own site. There's no network in it: Turnstile's own script
// is answered empty.
import { chromium, devices, firefox, webkit } from "playwright";
import { saveHot } from "../../src/features/catalogue/catalogue-repository.ts";
import { genres, keep, option, show } from "../helpers/titles.ts";
import { SCENARIOS } from "./scenarios.mjs";
import { start } from "./server.mjs";

const BROWSERS = [
	{ name: "android", type: chromium, options: devices["Pixel 7"] }, { name: "iphone", type: webkit, options: devices["iPhone 14"] },
	{ name: "firefox", type: firefox, options: { viewport: { width: 400, height: 860 } } }, { name: "desktop", type: chromium, options: { viewport: { width: 1440, height: 900 } } },
].filter((b) => !process.env.PHONES || process.env.PHONES.split(",").includes(b.name));
const word = process.argv[2];
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function fill(deps) {
	await keep(deps, [...Array.from({ length: 60 }, (_, i) => show(String(i + 1), `Laugh ${i + 1}`, { cast: [`Comic ${i + 1}`], directors: [`Director ${i + 1}`] })),
		show("61", "The Long Night", { genres: genres("mystery"), cast: ["Toni Collette"], streamingOptions: { au: [option("stan")] } }),
		...Array.from({ length: 6 }, (_, i) => show(String(70 + i), `Series ${i}`, { showType: "series", seasonCount: 2, genres: genres("drama") }))]);
	await saveHot(deps.db, ["1", "2", "3", "4", "5", "6", "7", "8", "70", "71", "72"]);
}

async function scenario(browser, b, s, port) {
	const site = await start(port, fill);
	const context = await browser.newContext(b.options);
	const page = await context.newPage(), problems = [];
	// A refusal a scenario asks for shows in the console as a failed load: only the page's own errors count.
	page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(m.text()); });
	page.on("pageerror", (e) => problems.push(String(e)));
	await page.route("https://challenges.cloudflare.com/**", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
	await page.route("https://cdn.movieofthenight.com/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: PIXEL }));
	page.setDefaultTimeout(10_000);
	try {
		await s.run({ page, base: `http://localhost:${port}`, site });
		if (problems.length) throw new Error(`page errors: ${problems.join(" | ")}`);
		console.log(`  ok   ${b.name}: ${s.name}`);
		return true;
	} catch (err) {
		console.log(`  FAIL ${b.name}: ${s.name}\n       ${String(err).split("\n").slice(0, 3).join(" ")}`);
		await page.screenshot({ path: `/out/${b.name}-${s.name.replace(/\W+/g, "-")}.png` }).catch((e) => console.log(`       no screenshot: ${e.message}`));
		return false;
	} finally {
		await context.close();
		site.server.close();
	}
}

const results = (await Promise.all(BROWSERS.map(async (b, i) => {
	const browser = await b.type.launch(), done = [];
	for (const s of SCENARIOS.filter((x) => (!word || x.name.includes(word)) && (!x.only || x.only === b.name))) done.push(await scenario(browser, b, s, 8800 + i * 50 + done.length));
	await browser.close();
	return done;
}))).flat();
const passed = results.filter(Boolean).length;
console.log(`\ne2e: ${passed} passed, ${results.length - passed} failed`);
process.exit(passed === results.length && passed > 0 ? 0 : 1);
