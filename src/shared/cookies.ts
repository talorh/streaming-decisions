/** A cookie the request sent, or null. */
export function readCookie(req: Request, name: string): string | null {
	for (const part of (req.headers.get("Cookie") ?? "").split(";")) {
		const at = part.indexOf("=");
		if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
	}
	return null;
}
