// The search index (Vectorize): every title's description as numbers, so "a heist that goes wrong" finds one.
export interface IndexedTitle { id: string; kind: "movie" | "series"; values: number[] }
export interface TitleIndexPort {
	save(titles: IndexedTitle[]): Promise<void>;
	remove(ids: string[]): Promise<void>;
	/** The ids of the titles closest in meaning, closest first (100 at most, Vectorize's limit). */
	closest(values: number[], kind?: "movie" | "series"): Promise<string[]>;
	/** The ids of the titles closest to this one, closest first. */
	like(id: string): Promise<string[]>;
}

export function createTitleIndex(index: VectorizeIndex): TitleIndexPort {
	return {
		async save(titles) {
			await index.upsert(titles.map((t) => ({ id: t.id, values: t.values, metadata: { kind: t.kind } })));
		},
		async remove(ids) {
			await index.deleteByIds(ids);
		},
		async closest(values, kind) {
			const found = await index.query(values, { topK: 100, ...(kind ? { filter: { kind } } : {}) });
			return found.matches.map((m) => m.id);
		},
		async like(id) {
			const [title] = await index.getByIds([id]);
			if (!title) return [];
			return (await index.query(title.values, { topK: 100 })).matches.map((m) => m.id).filter((other) => other !== id);
		},
	};
}
