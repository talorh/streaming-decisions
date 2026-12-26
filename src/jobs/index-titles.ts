// Every 15 minutes: titles that are new, or whose description changed, go into the search index.
import type { AppDeps } from "../app/deps.ts";
import { type DueTitle, markEmbedded, titlesDue } from "../features/catalogue/title-repository.ts";
import { genreName } from "../shared/genres.ts";

const A_BATCH = 50, A_RUN = 4000, AT_ONCE = 4;

export const describe = (t: DueTitle): string =>
	`${t.name}${t.year ? ` (${t.year})` : ""}, ${t.kind === "movie" ? "film" : "TV series"}. ${t.genres.map(genreName).join(", ")}. ${t.overview} With ${t.cast.slice(0, 4).join(", ")}.`;

export async function indexTitles(deps: AppDeps): Promise<Record<string, unknown>> {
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
	return { indexed: due.length };
}
