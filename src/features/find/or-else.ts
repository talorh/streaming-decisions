export type OrElse = <T>(part: string, work: Promise<T>, otherwise: T) => Promise<T>;

/** Non-fatal by design: the answer uses what the other parts found. Logged, never with the question. */
export const orElse: OrElse = async (part, work, otherwise) => {
	try {
		return await work;
	} catch (err) {
		console.error(JSON.stringify({ event: "suggest_part_failed", part, error: String(err) }));
		return otherwise;
	}
};
