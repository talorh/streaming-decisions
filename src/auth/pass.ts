// The pass: what a visitor's browser holds after Turnstile, so it isn't asked on every page. A random id and an end time,
// signed with PASS_SECRET (HMAC-SHA-256). It says nothing about who they are, and nothing is stored.
import type { AppConfig } from "../app/config.ts";
import { DAY_MS } from "../shared/time.ts";

export const PASS_COOKIE = "__Host-pass";
export const PASS_MS = 30 * DAY_MS;
/** When Turnstile couldn't be reached: long enough to pick something, then it's asked again. */
export const SHORT_PASS_MS = 3_600_000;

const bytes = (text: string) => new TextEncoder().encode(text);
const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
function fromBase64url(text: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[\w-]{43}$/.test(text)) return null;
	return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}
const keyFor = (config: AppConfig) => crypto.subtle.importKey("raw", bytes(config.passSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** A new pass's Set-Cookie. */
export async function passCookie(config: AppConfig, now: Date, lastsMs: number): Promise<string> {
	const text = `${base64url(crypto.getRandomValues(new Uint8Array(16)))}.${now.getTime() + lastsMs}`;
	const signature = base64url(new Uint8Array(await crypto.subtle.sign("HMAC", await keyFor(config), bytes(text))));
	return `${PASS_COOKIE}=${text}.${signature}; Path=/; Max-Age=${lastsMs / 1000}; HttpOnly; Secure; SameSite=Lax`;
}

/** The pass's id when it's one this site signed and it hasn't ended; otherwise null. */
export async function readPass(config: AppConfig, cookie: string | null, now: Date): Promise<string | null> {
	const [id, ends, signature] = cookie?.split(".") ?? [];
	const signed = signature ? fromBase64url(signature) : null;
	if (!id || !ends || !signed || !(Number(ends) > now.getTime())) return null;
	return (await crypto.subtle.verify("HMAC", await keyFor(config), signed, bytes(`${id}.${ends}`))) ? id : null;
}
