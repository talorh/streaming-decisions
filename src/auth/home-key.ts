// Who a day's limits count against, beside the pass, as anyone can get another pass: the visitor's address, signed with
// PASS_SECRET and the day. The address can't be read back from it, and tomorrow's is different.
import type { AppConfig } from "../app/config.ts";
import { melbourneDay } from "../shared/time.ts";

/** An IPv6 connection has as many addresses as it likes within its first four parts. */
function network(ip: string): string {
	if (!ip.includes(":")) return ip;
	const [front = "", back] = ip.split("::"), before = front.split(":").filter(Boolean), after = back?.split(":").filter(Boolean) ?? [];
	const all = back === undefined ? before : [...before, ...Array<string>(Math.max(0, 8 - before.length - after.length)).fill("0"), ...after];
	return all.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "").toLowerCase()).join(":");
}

export async function homeKey(config: AppConfig, ip: string, now: Date): Promise<string> {
	const bytes = (text: string) => new TextEncoder().encode(text);
	const key = await crypto.subtle.importKey("raw", bytes(config.passSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const signed = new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes(`home ${melbourneDay(now)} ${network(ip)}`)));
	return `home-${[...signed.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
