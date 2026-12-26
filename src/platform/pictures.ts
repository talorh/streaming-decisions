// Posters and backdrops. The film API's plan allows 1 GB of pictures a month, so each is fetched once and kept in R2.
import { CLIENT } from "./film-api.ts";

const HOST = "cdn.movieofthenight.com";
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 3 * 1024 * 1024;

export interface PicturesPort {
	kept(key: string): Promise<ReadableStream | null>;
	/** The picture from the film API, kept under `key`; null when it hasn't one to give. */
	fetchAndKeep(key: string, url: string): Promise<ArrayBuffer | null>;
}

export function createPictures(o: { bucket: R2Bucket; fetch?: typeof fetch }): PicturesPort {
	const call = o.fetch ?? fetch;
	return {
		kept: async (key) => (await o.bucket.get(key))?.body ?? null,
		async fetchAndKeep(key, url) {
			if (new URL(url).host !== HOST) throw new Error(`A picture from ${new URL(url).host}, not the film API`);
			const res = await call(url, { headers: { "User-Agent": CLIENT }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "manual" });
			if (!res.ok || res.headers.get("Content-Type") !== "image/jpeg" || Number(res.headers.get("Content-Length") ?? 0) > MAX_BYTES) {
				const said = res.ok ? "" : (await res.text()).replace(/<[^>]*>|\s+/g, " ").replace(/ +/g, " ").slice(0, 300);
				console.warn(JSON.stringify({ event: "picture_refused", key, status: res.status, type: res.headers.get("Content-Type"), cache: res.headers.get("X-Cache"), said }));
				return null;
			}
			const bytes = await res.arrayBuffer();
			await o.bucket.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } });
			return bytes;
		},
	};
}
