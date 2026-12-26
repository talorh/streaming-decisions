// Every 15 minutes: titles that are new, or whose description changed, go into the search index.
import type { AppDeps } from "../app/deps.ts";
import { type DueTitle, markEmbedded, titlesDue, titlesGone } from "../features/catalogue/title-repository.ts";
import { genreName } from "../shared/genres.ts";

const A_BATCH = 50, A_RUN = 8000, A_REMOVAL = 500, AT_ONCE = 4;

/** The story alone: with its name, "Paddington 2" is close to every other sequel. Names and people are looked up as such. */
export const describe = (t: DueTitle): string =>
	`${t.kind === "movie" ? "Film" : "TV series"}. ${t.genres.map(genreName).join(", ")}. ${t.overview || t.name}`;

export async function indexTitles(deps: AppDeps): Promise<Record<string, unknown>> {
	// Ones that can't be watched would only crowd out ones that can.
	const gone = await titlesGone(deps.db, A_RUN);
	for (let i = 0; i < gone.length; i += A_REMOVAL) {
		const ids = gone.slice(i, i + A_REMOVAL);
		await deps.index.remove(ids);
		await markEmbedded(deps.db, ids, null);
	}
	const due = await titlesDue(deps.db, A_RUN);
	const batches = Array.from({ length: Math.ceil(due.length / A_BATCH) }, (_, i) => due.slice(i * A_BATCH, (i + 1) * A_BATCH));
	const errors: unknown[] = [];
	const lane = async () => {
		for (let batch = batches.shift(); batch; batch = batches.shift()) {
			try {
				const values = await deps.ai.embed(batch.map(describe));
				await deps.index.save(batch.map((t, i) => ({ id: t.id, kind: t.kind, values: values[i] ?? [] })));
				await markEmbedded(deps.db, batch.map((t) => t.id), deps.now());
			} catch (err) {
				errors.push(err);
			}
		}
	};
	await Promise.all(Array.from({ length: AT_ONCE }, lane));
	if (errors.length) throw new AggregateError(errors, `${errors.length} batches of titles weren't indexed`);
	return { indexed: due.length, removed: gone.length };
}
