// Every 15 minutes: titles that are new, or whose description changed, go into the search index.
import type { AppDeps } from "../app/deps.ts";
import { type DueTitle, markEmbedded, titlesDue, titlesGone } from "../features/catalogue/title-repository.ts";
import { genreName } from "../shared/genres.ts";

/** The index refuses many small saves close together, so each is big; the embedder takes far fewer texts at a time. */
const A_BATCH = 500, AN_EMBED = 50, A_RUN = 8000, AT_ONCE = 2;

/** The story alone: with its name, "Paddington 2" is close to every other sequel. Names and people are looked up as such. */
export const describe = (t: DueTitle): string =>
	`${t.kind === "movie" ? "Film" : "TV series"}. ${t.genres.map(genreName).join(", ")}. ${t.overview || t.name}`;

/** The most ids the index removes at a time, and the most in a run, as it refuses many calls close together. */
const A_REMOVAL = 100, REMOVED_A_RUN = 1000;
/** Titles that can't be watched would only crowd out ones that can. */
async function clearGone(deps: AppDeps): Promise<number> {
	const gone = await titlesGone(deps.db, REMOVED_A_RUN);
	for (let i = 0; i < gone.length; i += A_REMOVAL) {
		const ids = gone.slice(i, i + A_REMOVAL);
		await deps.index.remove(ids);
		await markEmbedded(deps.db, ids, null);
	}
	return gone.length;
}

export async function indexTitles(deps: AppDeps): Promise<Record<string, unknown>> {
	const due = await titlesDue(deps.db, A_RUN);
	const batches = Array.from({ length: Math.ceil(due.length / A_BATCH) }, (_, i) => due.slice(i * A_BATCH, (i + 1) * A_BATCH));
	const errors: unknown[] = [];
	const lane = async () => {
		for (let batch = batches.shift(); batch; batch = batches.shift()) {
			try {
				const texts = batch.map(describe);
				const parts = Array.from({ length: Math.ceil(texts.length / AN_EMBED) }, (_, i) => texts.slice(i * AN_EMBED, (i + 1) * AN_EMBED));
				const values: number[][] = [];
				for (let i = 0; i < parts.length; i += AT_ONCE) values.push(...(await Promise.all(parts.slice(i, i + AT_ONCE).map((p) => deps.ai.embed(p)))).flat());
				await deps.index.save(batch.map((t, i) => ({ id: t.id, kind: t.kind, values: values[i] ?? [] })));
				await markEmbedded(deps.db, batch.map((t) => t.id), deps.now());
			} catch (err) {
				errors.push(err);
			}
		}
	};
	await Promise.all(Array.from({ length: AT_ONCE }, lane));
	const removed = await clearGone(deps).catch((err: unknown) => { errors.push(err); return 0; });
	if (errors.length) throw new AggregateError(errors, `${errors.length} parts of the search index's update failed`);
	return { indexed: due.length, removed };
}
